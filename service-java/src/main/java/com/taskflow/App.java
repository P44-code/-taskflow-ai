package com.taskflow;

import com.taskflow.model.SuggestRequest;
import com.taskflow.service.EmployeeSelectorService;
import com.taskflow.service.LlmClientService;
import io.javalin.Javalin;

import java.util.HashMap;
import java.util.Map;

public class App {
    public static void main(String[] args) {
        EmployeeSelectorService selectorService = new EmployeeSelectorService();
        LlmClientService llmClientService = new LlmClientService();

        Javalin app = Javalin.create(config -> {
            config.bundledPlugins.enableCors(cors -> cors.addRule(it -> it.anyHost()));
        }).start(8080);

        System.out.println("Java Service chalu ho gaya: http://localhost:8080");

        app.get("/", ctx -> ctx.result("TaskFlow Java Service is Live!"));

        app.post("/api/suggest", ctx -> {
            SuggestRequest request = ctx.bodyAsClass(SuggestRequest.class);

            if (request == null || request.employees == null || request.employees.isEmpty()) {
                ctx.status(400).json(Map.of("error", "No candidate employees provided in request"));
                return;
            }

            try {
                Map<String, Object> llmResult = llmClientService.suggestWithLlm(request);
                System.out.println("[AI Triage] Success via Groq LLM");
                ctx.json(llmResult);
            } catch (Exception e) {
                System.err.println("[AI Triage] LLM failed (" + e.getMessage() + "), using rule-based fallback.");
                Map<String, Object> fallbackResult = new HashMap<>(selectorService.findBestEmployee(request));
                fallbackResult.put("fallbackUsed", true);
                fallbackResult.put("source", "rule-based-fallback");
                ctx.json(fallbackResult);
            }
        });
    }
}
