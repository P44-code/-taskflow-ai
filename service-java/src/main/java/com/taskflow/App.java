package com.taskflow;

import com.taskflow.model.SuggestRequest;
import com.taskflow.otel.OtelConfig;
import com.taskflow.otel.TriageSpanProcessor;
import com.taskflow.service.EmployeeSelectorService;
import com.taskflow.service.LlmClientService;
import io.javalin.Javalin;
import io.javalin.http.Context;
import io.opentelemetry.api.OpenTelemetry;
import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.api.common.Attributes;
import io.opentelemetry.api.metrics.LongCounter;
import io.opentelemetry.api.metrics.Meter;
import io.opentelemetry.api.trace.Span;
import io.opentelemetry.api.trace.SpanKind;
import io.opentelemetry.api.trace.StatusCode;
import io.opentelemetry.api.trace.Tracer;
import io.opentelemetry.context.Scope;
import io.opentelemetry.context.propagation.TextMapGetter;

import java.util.HashMap;
import java.util.Map;

public class App {

    // Extracts W3C 'traceparent' & 'tracestate' headers from Javalin HTTP requests
    private static final TextMapGetter<Context> JAVALIN_GETTER = new TextMapGetter<>() {
        @Override
        public Iterable<String> keys(Context carrier) {
            return carrier.headerMap().keySet();
        }

        @Override
        public String get(Context carrier, String key) {
            if (carrier == null || key == null) return null;
            // HTTP headers are case-insensitive; Javalin stores original case in headerMap
            for (Map.Entry<String, String> entry : carrier.headerMap().entrySet()) {
                if (entry.getKey().equalsIgnoreCase(key)) {
                    return entry.getValue();
                }
            }
            return null;
        }
    };

    public static void main(String[] args) {
        // 1. Initialize Manual OpenTelemetry SDK
        OpenTelemetry openTelemetry = OtelConfig.initOpenTelemetry();
        Tracer tracer = openTelemetry.getTracer("com.taskflow.triage", "1.0.0");
        Meter meter = openTelemetry.getMeter("com.taskflow.triage");

        LongCounter triageCounter = meter.counterBuilder("triage.requests.total")
                .setDescription("Total AI task triage requests processed")
                .build();

        EmployeeSelectorService selectorService = new EmployeeSelectorService();
        LlmClientService llmClientService = new LlmClientService();

        Javalin app = Javalin.create(config -> {
            config.bundledPlugins.enableCors(cors -> cors.addRule(it -> it.anyHost()));
        }).start(8080);

        System.out.println("Java Service chalu ho gaya: http://localhost:8080");

        app.get("/", ctx -> ctx.result("TaskFlow Java Service is Live!"));

        app.post("/api/suggest", ctx -> {
            // 2. Extract incoming W3C traceparent context from Node.js
            io.opentelemetry.context.Context extractedContext = openTelemetry.getPropagators()
                    .getTextMapPropagator()
                    .extract(io.opentelemetry.context.Context.current(), ctx, JAVALIN_GETTER);

            Span serverSpan = tracer.spanBuilder("POST /api/suggest")
                    .setParent(extractedContext)
                    .setSpanKind(SpanKind.SERVER)
                    .startSpan();

            try (Scope scope = serverSpan.makeCurrent()) {
                SuggestRequest request = ctx.bodyAsClass(SuggestRequest.class);

                if (request == null || request.employees == null || request.employees.isEmpty()) {
                    serverSpan.setStatus(StatusCode.ERROR, "Empty employee list");
                    ctx.status(400).json(Map.of("error", "No candidate employees provided in request"));
                    return;
                }

                // Stamp candidate count & GenAI semantic attributes
                serverSpan.setAttribute(TriageSpanProcessor.TRIAGE_CANDIDATE_COUNT, (long) request.employees.size());
                serverSpan.setAttribute(AttributeKey.stringKey("gen_ai.system"), "groq");
                serverSpan.setAttribute(AttributeKey.stringKey("gen_ai.request.model"),
                        System.getenv().getOrDefault("GROQ_MODEL", "llama-3.1-8b-instant"));

                // 3. Child Span for Groq LLM call
                Span llmSpan = tracer.spanBuilder("groq.chat.completions")
                        .setSpanKind(SpanKind.CLIENT)
                        .startSpan();

                try (Scope llmScope = llmSpan.makeCurrent()) {
                    Map<String, Object> llmResult = llmClientService.suggestWithLlm(request);

                    serverSpan.setAttribute(TriageSpanProcessor.TRIAGE_FALLBACK_USED, false);
                    serverSpan.setAttribute(TriageSpanProcessor.TRIAGE_SOURCE, "groq-llm");
                    llmSpan.setStatus(StatusCode.OK);

                    triageCounter.add(1, Attributes.of(AttributeKey.stringKey("source"), "groq-llm"));
                    System.out.println("[AI Triage] Success via Groq LLM");
                    ctx.json(llmResult);
                } catch (Exception e) {
                    llmSpan.recordException(e);
                    llmSpan.setStatus(StatusCode.ERROR, e.getMessage());

                    // 4. Child Span for deterministic fallback
                    Span fallbackSpan = tracer.spanBuilder("triage.rule_based_fallback").startSpan();
                    try (Scope fbScope = fallbackSpan.makeCurrent()) {
                        System.err.println("[AI Triage] LLM failed (" + e.getMessage() + "), using rule-based fallback.");
                        Map<String, Object> fallbackResult = new HashMap<>(selectorService.findBestEmployee(request));
                        fallbackResult.put("fallbackUsed", true);
                        fallbackResult.put("source", "rule-based-fallback");

                        serverSpan.setAttribute(TriageSpanProcessor.TRIAGE_FALLBACK_USED, true);
                        serverSpan.setAttribute(TriageSpanProcessor.TRIAGE_SOURCE, "rule-based-fallback");

                        triageCounter.add(1, Attributes.of(AttributeKey.stringKey("source"), "rule-based-fallback"));
                        ctx.json(fallbackResult);
                    } finally {
                        fallbackSpan.end();
                    }
                } finally {
                    llmSpan.end();
                }
            } catch (Exception fatal) {
                serverSpan.recordException(fatal);
                serverSpan.setStatus(StatusCode.ERROR, fatal.getMessage());
                throw fatal;
            } finally {
                serverSpan.end();
            }
        });
    }
}
