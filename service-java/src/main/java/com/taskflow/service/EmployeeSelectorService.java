package com.taskflow.service;

import com.taskflow.model.EmployeeDto;
import com.taskflow.model.SuggestRequest;
import java.util.Map;

public class EmployeeSelectorService {

    public Map<String, Object> findBestEmployee(SuggestRequest request) {
        if (request.employees == null || request.employees.isEmpty()) {
            return Map.of("error", "No employees found");
        }

        EmployeeDto bestPick = null;
        int highestScore = -1;

        for (EmployeeDto emp : request.employees) {
            int score = 0;

            if (emp.product != null && emp.product.equalsIgnoreCase(request.product)) {
                score += 50;
            }

            score += Math.max(0, 30 - (emp.activeTasks * 5));

            if (score > highestScore) {
                highestScore = score;
                bestPick = emp;
            }
        }

        String reason = bestPick.name + " works on " + bestPick.product +
                        " and has only " + bestPick.activeTasks + " active task(s).";

        return Map.of(
            "recommendedEmployee", bestPick,
            "reason", reason,
            "score", highestScore
        );
    }
}
