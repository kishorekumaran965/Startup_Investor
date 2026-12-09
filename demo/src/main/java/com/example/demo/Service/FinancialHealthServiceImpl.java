package com.example.demo.Service;

import com.example.demo.DTO.FinancialHealthAnalysisDTO;
import com.example.demo.DTO.StartupFinancialRecordDTO;
import com.example.demo.Entity.*;
import com.example.demo.Repositary.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FinancialHealthServiceImpl implements FinancialHealthService {

    private final StartupRepositary startupRepository;
    private final UserRepositary userRepository;
    private final StartupFinancialRecordRepositary recordRepository;
    private final FinancialPredictionRepositary predictionRepository;
    private final RevenueForecastRepositary forecastRepository;
    private final FinancialAnomalyRepositary anomalyRepository;
    private final FinancialRecommendationRepositary recommendationRepository;
    private final FinancialModelVersionRepositary modelVersionRepository;
    private final FinancialSharingPermissionRepositary sharingPermissionRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();
    private static final String ML_ANALYZE_URL = "http://localhost:8000/v1/financial-health/analyze";

    private Startup verifyStartupAccess(Long startupId, String authEmail) {
        User user = userRepository.findByEmail(authEmail)
                .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
        Startup startup = startupRepository.findById(startupId)
                .orElseThrow(() -> new RuntimeException("Startup not found with ID: " + startupId));
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getRole().name());
        boolean isOwner = startup.getFounder() != null && startup.getFounder().getId().equals(user.getId());
        if (!isAdmin && !isOwner) {
            throw new RuntimeException("Access denied: You do not have permission to access financial intelligence for this startup.");
        }
        return startup;
    }

    private double nz(Double v) {
        return v != null ? v : 0.0;
    }

    private double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private void validateRecordDTO(StartupFinancialRecordDTO dto) {
        if (dto.getRecordMonth() == null || !dto.getRecordMonth().matches("^\\d{4}-\\d{2}$")) {
            throw new RuntimeException("Record month must be in YYYY-MM format.");
        }
        if (nz(dto.getMonthlyRevenue()) < 0 || nz(dto.getCurrentCashBalance()) < 0 || nz(dto.getTotalAssets()) < 0) {
            throw new RuntimeException("Revenue, cash balance, and total assets cannot be negative.");
        }
    }

    private void mapDtoToEntity(StartupFinancialRecordDTO dto, StartupFinancialRecord entity) {
        entity.setRecordMonth(dto.getRecordMonth());
        entity.setMonthlyRevenue(round2(nz(dto.getMonthlyRevenue())));
        entity.setAnnualRevenue(round2(nz(dto.getAnnualRevenue())));
        entity.setMonthlyOperatingExpenses(round2(nz(dto.getMonthlyOperatingExpenses())));
        entity.setCogs(round2(nz(dto.getCogs())));
        entity.setOtherOperatingExpenses(round2(nz(dto.getOtherOperatingExpenses())));
        entity.setCurrentCashBalance(round2(nz(dto.getCurrentCashBalance())));
        entity.setMonthlyCashBurnRate(round2(nz(dto.getMonthlyCashBurnRate())));
        entity.setMonthlyCashInflow(round2(nz(dto.getMonthlyCashInflow())));
        entity.setMonthlyCashOutflow(round2(nz(dto.getMonthlyCashOutflow())));
        entity.setTotalOutstandingDebt(round2(nz(dto.getTotalOutstandingDebt())));
        entity.setShortTermLiabilities(round2(nz(dto.getShortTermLiabilities())));
        entity.setLongTermLiabilities(round2(nz(dto.getLongTermLiabilities())));
        entity.setAccountsPayable(round2(nz(dto.getAccountsPayable())));
        entity.setAccountsReceivable(round2(nz(dto.getAccountsReceivable())));
        entity.setCurrentAssets(round2(nz(dto.getCurrentAssets())));
        entity.setTotalAssets(round2(nz(dto.getTotalAssets())));
        entity.setGrossProfitMargin(round2(nz(dto.getGrossProfitMargin())));
        entity.setNetProfitMargin(round2(nz(dto.getNetProfitMargin())));
        entity.setEbitda(dto.getEbitda() != null ? round2(dto.getEbitda()) : null);
        entity.setNotes(dto.getNotes());
        entity.setUpdatedAt(LocalDateTime.now());
    }

    private StartupFinancialRecordDTO toDTO(StartupFinancialRecord e) {
        StartupFinancialRecordDTO dto = new StartupFinancialRecordDTO();
        dto.setId(e.getId());
        dto.setStartupId(e.getStartup().getId());
        dto.setRecordMonth(e.getRecordMonth());
        dto.setMonthlyRevenue(e.getMonthlyRevenue());
        dto.setAnnualRevenue(e.getAnnualRevenue());
        dto.setMonthlyOperatingExpenses(e.getMonthlyOperatingExpenses());
        dto.setCogs(e.getCogs());
        dto.setOtherOperatingExpenses(e.getOtherOperatingExpenses());
        dto.setCurrentCashBalance(e.getCurrentCashBalance());
        dto.setMonthlyCashBurnRate(e.getMonthlyCashBurnRate());
        dto.setMonthlyCashInflow(e.getMonthlyCashInflow());
        dto.setMonthlyCashOutflow(e.getMonthlyCashOutflow());
        dto.setTotalOutstandingDebt(e.getTotalOutstandingDebt());
        dto.setShortTermLiabilities(e.getShortTermLiabilities());
        dto.setLongTermLiabilities(e.getLongTermLiabilities());
        dto.setAccountsPayable(e.getAccountsPayable());
        dto.setAccountsReceivable(e.getAccountsReceivable());
        dto.setCurrentAssets(e.getCurrentAssets());
        dto.setTotalAssets(e.getTotalAssets());
        dto.setGrossProfitMargin(e.getGrossProfitMargin());
        dto.setNetProfitMargin(e.getNetProfitMargin());
        dto.setEbitda(e.getEbitda());
        dto.setNotes(e.getNotes());
        return dto;
    }

    @Override
    @Transactional
    public StartupFinancialRecordDTO addFinancialRecord(StartupFinancialRecordDTO dto, String authEmail) {
        Startup startup = verifyStartupAccess(dto.getStartupId(), authEmail);
        validateRecordDTO(dto);

        StartupFinancialRecord entity = recordRepository
                .findByStartupIdAndRecordMonth(startup.getId(), dto.getRecordMonth())
                .orElseGet(() -> {
                    StartupFinancialRecord r = new StartupFinancialRecord();
                    r.setStartup(startup);
                    r.setCreatedAt(LocalDateTime.now());
                    return r;
                });

        mapDtoToEntity(dto, entity);
        return toDTO(recordRepository.save(entity));
    }

    @Override
    @Transactional
    public StartupFinancialRecordDTO updateFinancialRecord(Long id, StartupFinancialRecordDTO dto, String authEmail) {
        StartupFinancialRecord entity = recordRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Financial record not found"));
        verifyStartupAccess(entity.getStartup().getId(), authEmail);
        validateRecordDTO(dto);
        mapDtoToEntity(dto, entity);
        return toDTO(recordRepository.save(entity));
    }

    @Override
    public StartupFinancialRecordDTO getCurrentFinancialRecord(Long startupId, String authEmail) {
        verifyStartupAccess(startupId, authEmail);
        List<StartupFinancialRecord> list = recordRepository.findByStartupIdOrderByRecordMonthDesc(startupId);
        return list.isEmpty() ? null : toDTO(list.get(0));
    }

    @Override
    public List<StartupFinancialRecordDTO> getFinancialHistory(Long startupId, String authEmail) {
        verifyStartupAccess(startupId, authEmail);
        return recordRepository.findByStartupIdOrderByRecordMonthAsc(startupId).stream()
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    private Map<String, Object> toMlRecordPayload(StartupFinancialRecord r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("record_month", r.getRecordMonth());
        m.put("monthly_revenue", nz(r.getMonthlyRevenue()));
        m.put("annual_revenue", nz(r.getAnnualRevenue()));
        m.put("monthly_operating_expenses", nz(r.getMonthlyOperatingExpenses()));
        m.put("cogs", nz(r.getCogs()));
        m.put("other_operating_expenses", nz(r.getOtherOperatingExpenses()));
        m.put("current_cash_balance", nz(r.getCurrentCashBalance()));
        m.put("monthly_cash_burn_rate", nz(r.getMonthlyCashBurnRate()));
        m.put("monthly_cash_inflow", nz(r.getMonthlyCashInflow()));
        m.put("monthly_cash_outflow", nz(r.getMonthlyCashOutflow()));
        m.put("total_outstanding_debt", nz(r.getTotalOutstandingDebt()));
        m.put("short_term_liabilities", nz(r.getShortTermLiabilities()));
        m.put("long_term_liabilities", nz(r.getLongTermLiabilities()));
        m.put("accounts_payable", nz(r.getAccountsPayable()));
        m.put("accounts_receivable", nz(r.getAccountsReceivable()));
        m.put("current_assets", nz(r.getCurrentAssets()));
        m.put("total_assets", nz(r.getTotalAssets()));
        m.put("gross_profit_margin", nz(r.getGrossProfitMargin()));
        m.put("net_profit_margin", nz(r.getNetProfitMargin()));
        m.put("ebitda", r.getEbitda());
        return m;
    }

    @Override
    @Transactional
    @SuppressWarnings("unchecked")
    public FinancialHealthAnalysisDTO analyzeFinancialHealth(Long startupId, String authEmail) {
        Startup startup = verifyStartupAccess(startupId, authEmail);
        List<StartupFinancialRecord> history = recordRepository.findByStartupIdOrderByRecordMonthAsc(startupId);
        if (history.isEmpty()) {
            throw new RuntimeException("Please add at least one monthly financial record before running analysis.");
        }

        StartupFinancialRecord current = history.get(history.size() - 1);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("startup_id", startupId);
        payload.put("current_record", toMlRecordPayload(current));
        payload.put("history", history.stream().map(this::toMlRecordPayload).collect(Collectors.toList()));

        Map<String, Object> mlResp;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
            ResponseEntity<Map> resp = restTemplate.postForEntity(ML_ANALYZE_URL, entity, Map.class);
            mlResp = resp.getBody();
            if (mlResp == null) {
                mlResp = buildDeterministicFallback(startupId, current, history);
            }
        } catch (Exception e) {
            mlResp = buildDeterministicFallback(startupId, current, history);
        }

        // Save ModelVersion if present
        String modelVer = String.valueOf(mlResp.getOrDefault("model_version", "fh-fallback"));
        Object evalObj = mlResp.get("evaluation_metrics");
        if (evalObj instanceof Map<?, ?> && modelVersionRepository.findByVersionTag(modelVer).isEmpty()) {
            Map<String, Object> evalMap = (Map<String, Object>) evalObj;
            FinancialModelVersion mv = new FinancialModelVersion();
            mv.setVersionTag(modelVer);
            mv.setDatasetSource(String.valueOf(evalMap.getOrDefault("dataset_source", "synthetic_demonstration_v1")));
            try {
                mv.setXgboostMetricsJson(objectMapper.writeValueAsString(evalMap.get("xgboost_distress")));
                mv.setRandomForestMetricsJson(objectMapper.writeValueAsString(evalMap.get("random_forest_health")));
            } catch (Exception ignored) {}
            mv.setTrainedAt(LocalDateTime.now());
            mv.setActive(true);
            modelVersionRepository.save(mv);
        }

        // Persist FinancialPrediction
        FinancialPrediction pred = new FinancialPrediction();
        pred.setStartup(startup);
        pred.setFinancialRecord(current);
        pred.setModelVersion(modelVer);
        pred.setHealthScore(toDouble(mlResp.get("health_score")));
        pred.setHealthClassification(String.valueOf(mlResp.get("health_classification")));
        pred.setDistressProbability(toDouble(mlResp.get("distress_probability")));
        pred.setDistressRiskLevel(String.valueOf(mlResp.get("distress_risk_level")));

        Map<String, Object> runwayMap = (Map<String, Object>) mlResp.getOrDefault("cash_runway", Map.of());
        pred.setCashRunwayMonths(runwayMap.get("runway_months") instanceof Number
                ? ((Number) runwayMap.get("runway_months")).doubleValue() : null);
        pred.setEstimatedDepletionDate(String.valueOf(runwayMap.getOrDefault("estimated_depletion_date", "N/A")));

        Map<String, Object> shapMap = (Map<String, Object>) mlResp.getOrDefault("shap_xai", Map.of());
        pred.setShapSummaryText(String.valueOf(shapMap.getOrDefault("summary_explanation", "")));
        try {
            pred.setShapFactorsJson(objectMapper.writeValueAsString(shapMap.getOrDefault("top_factors", List.of())));
        } catch (Exception e) {
            pred.setShapFactorsJson("[]");
        }
        pred.setDecisionSupportDisclaimer(String.valueOf(mlResp.getOrDefault("decision_support_disclaimer", "")));
        pred.setAnalyzedAt(LocalDateTime.now());
        FinancialPrediction savedPred = predictionRepository.save(pred);

        // Persist RevenueForecasts
        Map<String, Object> revForecastMap = (Map<String, Object>) mlResp.getOrDefault("revenue_forecast", Map.of());
        List<Map<String, Object>> fRows = (List<Map<String, Object>>) revForecastMap.getOrDefault("monthly_forecasts", List.of());
        for (Map<String, Object> row : fRows) {
            RevenueForecast rf = new RevenueForecast();
            rf.setStartup(startup);
            rf.setPredictionId(savedPred.getId());
            rf.setHorizonMonths(((Number) row.get("horizon_months")).intValue());
            rf.setForecastMonth(String.valueOf(row.get("forecast_month")));
            rf.setPredictedRevenue(toDouble(row.get("predicted_revenue")));
            rf.setGrowthRatePct(toDouble(row.get("growth_rate_pct")));
            rf.setModelUsed(String.valueOf(row.getOrDefault("model_used", "Linear_Regression")));
            rf.setGeneratedAt(LocalDateTime.now());
            forecastRepository.save(rf);
        }

        // Persist FinancialAnomalies
        List<Map<String, Object>> anomRows = (List<Map<String, Object>>) mlResp.getOrDefault("anomalies", List.of());
        for (Map<String, Object> row : anomRows) {
            FinancialAnomaly fa = new FinancialAnomaly();
            fa.setStartup(startup);
            fa.setPredictionId(savedPred.getId());
            fa.setRecordMonth(String.valueOf(row.getOrDefault("record_month", current.getRecordMonth())));
            fa.setMetricName(String.valueOf(row.getOrDefault("metric_name", "Financial Metric")));
            fa.setSeverity(String.valueOf(row.getOrDefault("severity", "MEDIUM")));
            fa.setAnomalyScore(toDouble(row.get("anomaly_score")));
            fa.setExplanation(String.valueOf(row.getOrDefault("explanation", "")));
            fa.setDetectedAt(LocalDateTime.now());
            anomalyRepository.save(fa);
        }

        // Persist FinancialRecommendations
        List<Map<String, Object>> recRows = (List<Map<String, Object>>) mlResp.getOrDefault("recommendations", List.of());
        for (Map<String, Object> row : recRows) {
            FinancialRecommendation fr = new FinancialRecommendation();
            fr.setStartup(startup);
            fr.setPredictionId(savedPred.getId());
            fr.setCategory(String.valueOf(row.getOrDefault("category", "General")));
            fr.setPriority(String.valueOf(row.getOrDefault("priority", "MEDIUM")));
            fr.setTitle(String.valueOf(row.getOrDefault("title", "Recommendation")));
            fr.setDescription(String.valueOf(row.getOrDefault("description", "")));
            fr.setProblem(row.get("problem") != null ? String.valueOf(row.get("problem")) : null);
            fr.setWhyItMatters(row.get("why_it_matters") != null ? String.valueOf(row.get("why_it_matters")) : null);
            fr.setSuggestedAction(row.get("suggested_action") != null ? String.valueOf(row.get("suggested_action")) : null);
            fr.setExpectedBenefit(row.get("expected_benefit") != null ? String.valueOf(row.get("expected_benefit")) : null);
            fr.setTargetMetric(String.valueOf(row.getOrDefault("target_metric", "")));
            fr.setCreatedAt(LocalDateTime.now());
            recommendationRepository.save(fr);
        }

        return assembleAnalysisDTO(startup, savedPred, current, evalObj instanceof Map ? (Map<String, Object>) evalObj : null);
    }

    @Override
    public FinancialHealthAnalysisDTO getLatestAnalysis(Long startupId, String authEmail) {
        Startup startup = verifyStartupAccess(startupId, authEmail);
        Optional<FinancialPrediction> opt = predictionRepository.findTopByStartupIdOrderByAnalyzedAtDesc(startupId);
        if (opt.isEmpty()) {
            return null;
        }
        FinancialPrediction pred = opt.get();
        StartupFinancialRecord rec = pred.getFinancialRecord();
        Map<String, Object> modelEval = null;
        Optional<FinancialModelVersion> mvOpt = modelVersionRepository.findByVersionTag(pred.getModelVersion());
        if (mvOpt.isPresent()) {
            try {
                modelEval = new LinkedHashMap<>();
                modelEval.put("model_version", mvOpt.get().getVersionTag());
                modelEval.put("dataset_source", mvOpt.get().getDatasetSource());
                if (mvOpt.get().getXgboostMetricsJson() != null) {
                    modelEval.put("xgboost_distress", objectMapper.readValue(mvOpt.get().getXgboostMetricsJson(), new TypeReference<Map<String, Object>>() {}));
                }
                if (mvOpt.get().getRandomForestMetricsJson() != null) {
                    modelEval.put("random_forest_health", objectMapper.readValue(mvOpt.get().getRandomForestMetricsJson(), new TypeReference<Map<String, Object>>() {}));
                }
            } catch (Exception ignored) {}
        }
        return assembleAnalysisDTO(startup, pred, rec, modelEval);
    }

    private FinancialHealthAnalysisDTO assembleAnalysisDTO(
            Startup startup,
            FinancialPrediction pred,
            StartupFinancialRecord rec,
            Map<String, Object> modelEval) {

        FinancialHealthAnalysisDTO dto = new FinancialHealthAnalysisDTO();
        dto.setPredictionId(pred.getId());
        dto.setStartupId(startup.getId());
        dto.setStartupName(startup.getName());
        dto.setRecordMonth(rec != null ? rec.getRecordMonth() : null);
        dto.setModelVersion(pred.getModelVersion());
        dto.setAnalyzedAt(pred.getAnalyzedAt());

        dto.setHealthScore(pred.getHealthScore());
        dto.setHealthClassification(pred.getHealthClassification());
        dto.setDistressProbability(pred.getDistressProbability());
        dto.setDistressRiskLevel(pred.getDistressRiskLevel());

        dto.setCashRunwayMonths(pred.getCashRunwayMonths());
        dto.setCurrentCashBalance(rec != null ? rec.getCurrentCashBalance() : 0.0);
        dto.setMonthlyNetBurnRate(rec != null ? rec.getMonthlyCashBurnRate() : 0.0);
        dto.setEstimatedDepletionDate(pred.getEstimatedDepletionDate());

        List<RevenueForecast> fList = forecastRepository.findByStartupIdAndPredictionIdOrderByHorizonMonthsAsc(startup.getId(), pred.getId());
        List<Map<String, Object>> fMaps = fList.stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("horizonMonths", f.getHorizonMonths());
            m.put("forecastMonth", f.getForecastMonth());
            m.put("predictedRevenue", f.getPredictedRevenue());
            m.put("growthRatePct", f.getGrowthRatePct());
            m.put("modelUsed", f.getModelUsed());
            return m;
        }).collect(Collectors.toList());
        dto.setRevenueForecasts(fMaps);
        if (fList.size() >= 3) dto.setForecast3Month(fList.get(2).getPredictedRevenue());
        if (fList.size() >= 6) dto.setForecast6Month(fList.get(5).getPredictedRevenue());
        if (fList.size() >= 12) dto.setForecast12Month(fList.get(11).getPredictedRevenue());

        List<FinancialAnomaly> aList = anomalyRepository.findByStartupIdAndPredictionIdOrderByDetectedAtDesc(startup.getId(), pred.getId());
        dto.setAnomalies(aList.stream().map(a -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", a.getId());
            m.put("recordMonth", a.getRecordMonth());
            m.put("metricName", a.getMetricName());
            m.put("severity", a.getSeverity());
            m.put("anomalyScore", a.getAnomalyScore());
            m.put("explanation", a.getExplanation());
            return m;
        }).collect(Collectors.toList()));

        dto.setShapSummaryText(pred.getShapSummaryText());
        try {
            dto.setShapFactors(objectMapper.readValue(pred.getShapFactorsJson(), new TypeReference<List<Map<String, Object>>>() {}));
        } catch (Exception e) {
            dto.setShapFactors(List.of());
        }

        List<FinancialRecommendation> rList = recommendationRepository.findByStartupIdAndPredictionIdOrderByIdAsc(startup.getId(), pred.getId());
        dto.setRecommendations(rList.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("category", r.getCategory());
            m.put("priority", r.getPriority());
            m.put("title", r.getTitle());
            m.put("description", r.getDescription());
            m.put("problem", r.getProblem());
            m.put("whyItMatters", r.getWhyItMatters());
            m.put("suggestedAction", r.getSuggestedAction());
            m.put("expectedBenefit", r.getExpectedBenefit());
            m.put("targetMetric", r.getTargetMetric());
            return m;
        }).collect(Collectors.toList()));

        dto.setModelEvaluation(modelEval);
        dto.setDecisionSupportDisclaimer(pred.getDecisionSupportDisclaimer());
        return dto;
    }

    @Override
    public Map<String, Object> getHealthScore(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        if (a == null) return Map.of("available", false);
        return Map.of("available", true, "healthScore", a.getHealthScore(), "healthClassification", a.getHealthClassification(), "modelVersion", a.getModelVersion());
    }

    @Override
    public Map<String, Object> getDistressRisk(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        if (a == null) return Map.of("available", false);
        return Map.of("available", true, "distressProbability", a.getDistressProbability(), "distressRiskLevel", a.getDistressRiskLevel(), "shapSummaryText", a.getShapSummaryText());
    }

    @Override
    public Map<String, Object> getCashRunway(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        if (a == null) return Map.of("available", false);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("available", true);
        m.put("cashRunwayMonths", a.getCashRunwayMonths());
        m.put("currentCashBalance", a.getCurrentCashBalance());
        m.put("monthlyNetBurnRate", a.getMonthlyNetBurnRate());
        m.put("estimatedDepletionDate", a.getEstimatedDepletionDate());
        return m;
    }

    @Override
    public List<Map<String, Object>> getRevenueForecasts(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        return a != null ? a.getRevenueForecasts() : List.of();
    }

    @Override
    public List<Map<String, Object>> getAnomalies(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        return a != null ? a.getAnomalies() : List.of();
    }

    @Override
    public List<Map<String, Object>> getRecommendations(Long startupId, String authEmail) {
        FinancialHealthAnalysisDTO a = getLatestAnalysis(startupId, authEmail);
        return a != null ? a.getRecommendations() : List.of();
    }

    @Override
    public Map<String, Object> getInvestorHealthOverview(Long startupId, String authEmail) {
        userRepository.findByEmail(authEmail)
                .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
        Startup startup = startupRepository.findById(startupId)
                .orElseThrow(() -> new RuntimeException("Startup not found"));

        FinancialSharingPermission perm = sharingPermissionRepository.findByStartupId(startupId).orElse(null);
        boolean allowAi = perm != null && perm.isShareAiHealthInsights();
        boolean allowRunway = perm != null && perm.isShareCashFlowAndRunway();
        boolean allowRevenue = perm != null && perm.isShareRevenueSummary();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("startupId", startupId);
        out.put("startupName", startup.getName());

        if (!allowAi && !allowRunway && !allowRevenue) {
            out.put("authorized", false);
            out.put("message", "Detailed financial health analytics are currently restricted by the founder.");
            return out;
        }

        out.put("authorized", true);
        Optional<FinancialPrediction> predOpt = predictionRepository.findTopByStartupIdOrderByAnalyzedAtDesc(startupId);
        List<StartupFinancialRecord> hist = recordRepository.findByStartupIdOrderByRecordMonthAsc(startupId);

        if (predOpt.isEmpty()) {
            out.put("hasAnalysis", false);
            return out;
        }

        FinancialPrediction pred = predOpt.get();
        out.put("hasAnalysis", true);

        if (allowAi) {
            out.put("healthScore", pred.getHealthScore());
            out.put("healthClassification", pred.getHealthClassification());
            String riskLevel = pred.getDistressRiskLevel();
            out.put("riskClassification", "Medium".equalsIgnoreCase(riskLevel) ? "Moderate Risk" : riskLevel + " Risk");
            out.put("summaryExplanation", pred.getShapSummaryText());

            try {
                List<Map<String, Object>> factors = objectMapper.readValue(
                        pred.getShapFactorsJson(), new TypeReference<List<Map<String, Object>>>() {});
                List<String> strengths = factors.stream()
                        .filter(f -> "REDUCES_RISK".equals(f.get("impact")))
                        .limit(3)
                        .map(f -> String.valueOf(f.get("label")))
                        .collect(Collectors.toList());
                List<String> concerns = factors.stream()
                        .filter(f -> "INCREASES_RISK".equals(f.get("impact")))
                        .limit(3)
                        .map(f -> String.valueOf(f.get("label")))
                        .collect(Collectors.toList());
                out.put("keyStrengths", strengths);
                out.put("majorConcerns", concerns);
            } catch (Exception ignored) {
                out.put("keyStrengths", List.of());
                out.put("majorConcerns", List.of());
            }
        }

        if (allowRunway) {
            out.put("cashRunwayMonths", pred.getCashRunwayMonths());
            out.put("estimatedDepletionDate", pred.getEstimatedDepletionDate());
            if (!hist.isEmpty()) {
                StartupFinancialRecord latest = hist.get(hist.size() - 1);
                out.put("currentCashBalance", latest.getCurrentCashBalance());
                out.put("monthlyBurnRate", latest.getMonthlyCashBurnRate());
            }
        }

        if (allowRevenue && hist.size() >= 2) {
            double prevRev = nz(hist.get(hist.size() - 2).getMonthlyRevenue());
            double currRev = nz(hist.get(hist.size() - 1).getMonthlyRevenue());
            if (prevRev > 0) {
                out.put("revenueGrowthPct", round2(((currRev - prevRev) / prevRev) * 100.0));
            }
        }

        return out;
    }

    private double toDouble(Object o) {
        return o instanceof Number ? round2(((Number) o).doubleValue()) : 0.0;
    }

    private Map<String, Object> buildDeterministicFallback(Long startupId, StartupFinancialRecord cur, List<StartupFinancialRecord> history) {
        double rev = nz(cur.getMonthlyRevenue());
        double exp = nz(cur.getMonthlyOperatingExpenses());
        double cash = nz(cur.getCurrentCashBalance());
        double burn = nz(cur.getMonthlyCashBurnRate());
        if (burn <= 0 && nz(cur.getMonthlyCashOutflow()) > nz(cur.getMonthlyCashInflow())) {
            burn = nz(cur.getMonthlyCashOutflow()) - nz(cur.getMonthlyCashInflow());
        }

        Double runway = burn > 0 ? (cash > 0 ? round2(cash / burn) : 0.0) : null;
        YearMonth ym = YearMonth.parse(cur.getRecordMonth());
        String depletion = runway != null ? ym.plusMonths(Math.round(runway)).toString() : "Sustainable (Zero Net Burn)";

        double score = 68.0;
        if (rev >= exp) score += 15;
        if (runway != null && runway < 6) score -= 22;
        score = Math.max(10.0, Math.min(95.0, score));
        String healthClass = score >= 80 ? "Healthy" : (score >= 60 ? "Stable" : (score >= 40 ? "Financially Vulnerable" : "Critical"));
        double distressPct = round2(100.0 - score);
        String riskLevel = distressPct >= 66 ? "High" : (distressPct >= 33 ? "Medium" : "Low");

        List<Map<String, Object>> forecasts = new ArrayList<>();
        for (int h = 1; h <= 12; h++) {
            Map<String, Object> f = new LinkedHashMap<>();
            f.put("horizon_months", h);
            f.put("forecast_month", ym.plusMonths(h).toString());
            f.put("predicted_revenue", round2(rev * (1 + 0.03 * h)));
            f.put("growth_rate_pct", round2(3.0 * h));
            f.put("model_used", "Rule_Based_Fallback");
            forecasts.add(f);
        }

        Map<String, Object> runwayFallback = new LinkedHashMap<>();
        runwayFallback.put("runway_months", runway);
        runwayFallback.put("estimated_depletion_date", depletion);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("startup_id", startupId);
        resp.put("model_version", "rule-based-fallback");
        resp.put("health_score", score);
        resp.put("health_classification", healthClass);
        resp.put("distress_probability", distressPct);
        resp.put("distress_risk_level", riskLevel);
        resp.put("cash_runway", runwayFallback);
        resp.put("revenue_forecast", Map.of("monthly_forecasts", forecasts));
        resp.put("anomalies", List.of());
        resp.put("shap_xai", Map.of(
                "summary_explanation", "Rule-based fallback active (start Python ml_service on port 8000 for XGBoost + SHAP inference).",
                "top_factors", List.of()
        ));
        resp.put("recommendations", List.of(Map.of(
                "category", "System",
                "priority", "MEDIUM",
                "title", "Start Python ML Service for Full SHAP & XGBoost Analysis",
                "description", "Run uvicorn serve_api:app --port 8000 in ml_service/ to enable trained XGBoost, Random Forest, Isolation Forest, and SHAP explainability.",
                "target_metric", "ml_service"
        )));
        resp.put("decision_support_disclaimer", "Rule-based fallback active. Start Python ml_service for trained ML predictions.");
        return resp;
    }
}
