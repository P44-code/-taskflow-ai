package com.taskflow.otel;

import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.context.Context;
import io.opentelemetry.sdk.trace.ReadWriteSpan;
import io.opentelemetry.sdk.trace.ReadableSpan;
import io.opentelemetry.sdk.trace.SpanProcessor;

public class TriageSpanProcessor implements SpanProcessor {

    public static final AttributeKey<String> TRIAGE_PIPELINE = AttributeKey.stringKey("triage.pipeline");
    public static final AttributeKey<Boolean> TRIAGE_FALLBACK_USED = AttributeKey.booleanKey("triage.fallback_used");
    public static final AttributeKey<Long> TRIAGE_CANDIDATE_COUNT = AttributeKey.longKey("triage.candidate_count");
    public static final AttributeKey<String> TRIAGE_SOURCE = AttributeKey.stringKey("triage.source");

    @Override
    public void onStart(Context parentContext, ReadWriteSpan span) {
        // Automatically tag every span created inside the triage service
        span.setAttribute(TRIAGE_PIPELINE, "taskflow-ai-triage");
    }

    @Override
    public boolean isStartRequired() {
        return true;
    }

    @Override
    public void onEnd(ReadableSpan span) {
        // Hook available for custom span post-processing or audit logging
    }

    @Override
    public boolean isEndRequired() {
        return false;
    }
}
