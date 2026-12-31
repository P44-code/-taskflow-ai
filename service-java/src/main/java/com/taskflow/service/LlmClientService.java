package com.taskflow.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.taskflow.model.EmployeeDto;
import com.taskflow.model.SuggestRequest;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class LlmClientService {

    private static final String DEFAULT_GROQ_URL = "https://groq.com";
    private static final String DEFAULT_MODEL = "llama-3.1-8b-instant";

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final String groqUrl;
    private final String model;

    public LlmClientService() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
        this.objectMapper = new ObjectMapper();

        String envUrl = System.getenv("GROQ_API_URL");
        this.groqUrl = (envUrl != null && !envUrl.isBlank()) ? envUrl.trim() : DEFAULT_GROQ_URL;

        String envModel = System.getenv("GROQ_MODEL");
        this.model = (envModel != null && !envModel.isBlank()) ? envModel.trim() : DEFAULT_MODEL;
    }

    public Map<String, Object> suggestWithLlm(SuggestRequest request) throws Exception {
        // 1. Resolve API key safely (checks your custom 'groq-key' first, then standard 'GROQ_API_KEY')
        String apiKey = resolveApiKey();

        // 2. Validate request payload before burning network budget
        if (request == null || request.employees == null || request.employees.isEmpty()) {
            throw new IllegalArgumentException("Candidate employee list is null or empty");
        }

        String safeTitle = (request.title != null && !request.title.isBlank()) ? request.title.trim() : "General Engineering Task";
        String safeProduct = (request.product != null && !request.product.isBlank()) ? request.product.trim() : "General";

        String candidatesJson = objectMapper.writeValueAsString(request.employees);

        String systemPrompt = "You are a technical engineering manager. Select the best engineer for the task based on product expertise and low activeTasks workload. " +
                "Respond ONLY with raw JSON (no markdown) in this exact schema: " +
                "{\"employeeName\": \"<exact name from list>\", \"reason\": \"<1 concise sentence>\", \"score\": <integer 1-100>}";

        String userPrompt = String.format(
                "Task Title: %s\nTarget Product: %s\nAvailable Engineers: %s",
                safeTitle, safeProduct, candidatesJson
        );

        Map<String, Object> payload = new HashMap<>();
        payload.put("model", this.model);
        payload.put("temperature", 0.2);
        payload.put("response_format", Map.of("type", "json_object"));
        payload.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userPrompt)
        ));

        String requestBody = objectMapper.writeValueAsString(payload);

        HttpRequest httpRequest = HttpRequest.newBuilder()
                .uri(URI.create(this.groqUrl))
                .timeout(Duration.ofMillis(3500))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(requestBody))
                .build();

        HttpResponse<String> response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());

        if (response.statusCode() != 200) {
            throw new RuntimeException("Groq API HTTP " + response.statusCode() + ": " + response.body());
        }

        // 3. Null-safe JSON traversal (prevents NPE if 'choices' is missing or empty)
        JsonNode rootNode = objectMapper.readTree(response.body());
        JsonNode choicesNode = rootNode.path("choices");
        if (!choicesNode.isArray() || choicesNode.isEmpty()) {
            throw new RuntimeException("Groq response missing 'choices' array: " + response.body());
        }

        String rawContent = choicesNode.get(0).path("message").path("content").asText("");
        if (rawContent.isBlank()) {
            throw new RuntimeException("Groq returned empty message content");
        }

        // 4. Strip accidental markdown fences (```json ... ```) before parsing
        String cleanJson = stripMarkdownFences(rawContent);
        JsonNode llmChoice = objectMapper.readTree(cleanJson);

        String chosenName = llmChoice.path("employeeName").asText("").trim();
        if (chosenName.isEmpty()) {
            throw new RuntimeException("LLM JSON missing 'employeeName': " + cleanJson);
        }

        String reason = llmChoice.path("reason").asText("Selected by Groq AI based on product fit and low active workload.");
        int rawScore = llmChoice.path("score").asInt(85);
        int clampedScore = Math.max(1, Math.min(100, rawScore)); // Keep score strictly within 1..100

        // 5. Match chosen name back to EmployeeDto (exact case-insensitive match, then partial fallback)
        EmployeeDto matchedEmployee = request.employees.stream()
                .filter(emp -> emp.name != null && emp.name.trim().equalsIgnoreCase(chosenName))
                .findFirst()
                .or(() -> request.employees.stream()
                        .filter(emp -> emp.name != null && emp.name.toLowerCase().contains(chosenName.toLowerCase()))
                        .findFirst())
                .orElseThrow(() -> new RuntimeException("LLM hallucinated unknown employee: '" + chosenName + "'"));

        // 6. Use HashMap instead of Map.of() so null fields never throw NullPointerException
        Map<String, Object> result = new HashMap<>();
        result.put("recommendedEmployee", matchedEmployee);
        result.put("reason", reason);
        result.put("score", clampedScore);
        result.put("fallbackUsed", false);
        result.put("source", "groq-llm");
        return result;
    }

    private String resolveApiKey() {
        String key = System.getenv("groq-key");
        if (key == null || key.isBlank()) {
            key = System.getenv("GROQ_API_KEY");
        }
        if (key == null || key.isBlank()) {
            throw new IllegalStateException("Missing API key: neither 'groq-key' nor 'GROQ_API_KEY' is set");
        }
        return key.trim();
    }

    private String stripMarkdownFences(String text) {
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            trimmed = trimmed.replaceFirst("^```(?:json)?\\s*", "");
            trimmed = trimmed.replaceFirst("\\s*```$", "");
        }
        return trimmed.trim();
    }
}
