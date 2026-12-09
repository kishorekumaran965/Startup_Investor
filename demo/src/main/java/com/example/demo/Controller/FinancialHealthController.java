package com.example.demo.Controller;

import com.example.demo.DTO.FinancialHealthAnalysisDTO;
import com.example.demo.DTO.StartupFinancialRecordDTO;
import com.example.demo.Service.FinancialHealthService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/financial-health")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class FinancialHealthController {

    private final FinancialHealthService financialHealthService;

    @PostMapping("/records")
    public ResponseEntity<StartupFinancialRecordDTO> addRecord(
            @RequestBody StartupFinancialRecordDTO dto,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.addFinancialRecord(dto, auth.getName()));
    }

    @PutMapping("/records/{id}")
    public ResponseEntity<StartupFinancialRecordDTO> updateRecord(
            @PathVariable Long id,
            @RequestBody StartupFinancialRecordDTO dto,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.updateFinancialRecord(id, dto, auth.getName()));
    }

    @GetMapping("/records/current/{startupId}")
    public ResponseEntity<StartupFinancialRecordDTO> getCurrentRecord(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getCurrentFinancialRecord(startupId, auth.getName()));
    }

    @GetMapping("/records/history/{startupId}")
    public ResponseEntity<List<StartupFinancialRecordDTO>> getHistory(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getFinancialHistory(startupId, auth.getName()));
    }

    @PostMapping("/analyze/{startupId}")
    public ResponseEntity<FinancialHealthAnalysisDTO> analyze(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.analyzeFinancialHealth(startupId, auth.getName()));
    }

    @GetMapping("/analysis/{startupId}")
    public ResponseEntity<FinancialHealthAnalysisDTO> getAnalysis(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getLatestAnalysis(startupId, auth.getName()));
    }

    @GetMapping("/health-score/{startupId}")
    public ResponseEntity<Map<String, Object>> getHealthScore(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getHealthScore(startupId, auth.getName()));
    }

    @GetMapping("/distress-risk/{startupId}")
    public ResponseEntity<Map<String, Object>> getDistressRisk(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getDistressRisk(startupId, auth.getName()));
    }

    @GetMapping("/cash-runway/{startupId}")
    public ResponseEntity<Map<String, Object>> getCashRunway(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getCashRunway(startupId, auth.getName()));
    }

    @GetMapping("/forecasts/{startupId}")
    public ResponseEntity<List<Map<String, Object>>> getForecasts(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getRevenueForecasts(startupId, auth.getName()));
    }

    @GetMapping("/anomalies/{startupId}")
    public ResponseEntity<List<Map<String, Object>>> getAnomalies(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getAnomalies(startupId, auth.getName()));
    }

    @GetMapping("/recommendations/{startupId}")
    public ResponseEntity<List<Map<String, Object>>> getRecommendations(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getRecommendations(startupId, auth.getName()));
    }

    @GetMapping("/investor-overview/{startupId}")
    public ResponseEntity<Map<String, Object>> getInvestorOverview(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialHealthService.getInvestorHealthOverview(startupId, auth.getName()));
    }
}
