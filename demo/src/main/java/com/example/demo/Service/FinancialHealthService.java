package com.example.demo.Service;

import com.example.demo.DTO.FinancialHealthAnalysisDTO;
import com.example.demo.DTO.StartupFinancialRecordDTO;

import java.util.List;
import java.util.Map;

public interface FinancialHealthService {

    StartupFinancialRecordDTO addFinancialRecord(StartupFinancialRecordDTO dto, String authEmail);
    StartupFinancialRecordDTO updateFinancialRecord(Long id, StartupFinancialRecordDTO dto, String authEmail);
    StartupFinancialRecordDTO getCurrentFinancialRecord(Long startupId, String authEmail);
    List<StartupFinancialRecordDTO> getFinancialHistory(Long startupId, String authEmail);

    FinancialHealthAnalysisDTO analyzeFinancialHealth(Long startupId, String authEmail);
    FinancialHealthAnalysisDTO getLatestAnalysis(Long startupId, String authEmail);

    Map<String, Object> getHealthScore(Long startupId, String authEmail);
    Map<String, Object> getDistressRisk(Long startupId, String authEmail);
    Map<String, Object> getCashRunway(Long startupId, String authEmail);
    List<Map<String, Object>> getRevenueForecasts(Long startupId, String authEmail);
    List<Map<String, Object>> getAnomalies(Long startupId, String authEmail);
    List<Map<String, Object>> getRecommendations(Long startupId, String authEmail);
    Map<String, Object> getInvestorHealthOverview(Long startupId, String authEmail);
}
