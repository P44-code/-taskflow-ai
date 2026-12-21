package com.taskflow;

import com.taskflow.model.SuggestRequest;
import com.taskflow.service.EmployeeSelectorService;
import io.javalin.Javalin;

public class App {
    public static void main(String[] args) {
        EmployeeSelectorService selectorService = new EmployeeSelectorService();

        Javalin app = Javalin.create(config -> {
            config.bundledPlugins.enableCors(cors -> cors.addRule(it -> it.anyHost()));
        }).start(8080);

        System.out.println("Java Service chalu ho gaya: http://localhost:8080");

        app.get("/", ctx -> ctx.result("TaskFlow Java Service is Live!"));

        app.post("/api/suggest", ctx -> {
            SuggestRequest request = ctx.bodyAsClass(SuggestRequest.class);
            var result = selectorService.findBestEmployee(request);
            ctx.json(result);
        });
    }
}
