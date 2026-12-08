package com.example.demo.Service;

import com.example.demo.DTO.*;
import com.example.demo.Entity.*;
import com.example.demo.Repositary.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FinancialServiceImpl implements FinancialService {

    private final StartupRepositary startupRepository;
    private final UserRepositary userRepository;
    private final IncomeTransactionRepositary incomeRepository;
    private final ExpenseTransactionRepositary expenseRepository;
    private final CashFlowRecordRepositary cashFlowRepository;
    private final FinancialReportRepositary reportRepository;
    private final FinancialForecastRepositary forecastRepository;
    private final FinancialSharingPermissionRepositary sharingRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();
    private static final String ML_FINANCIAL_ENDPOINT = "http://localhost:8000/v1/financial-insights";
    private final Path receiptStorageLocation = Paths.get("uploads/receipts").toAbsolutePath().normalize();

    private User getAuthenticatedUser(String authEmail) {
        return userRepository.findByEmail(authEmail)
                .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
    }

    private Startup verifyStartupOwnerOrAdmin(Long startupId, String authEmail) {
        User user = getAuthenticatedUser(authEmail);
        Startup startup = startupRepository.findById(startupId)
                .orElseThrow(() -> new RuntimeException("Startup not found with ID: " + startupId));
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getRole().name());
        boolean isOwner = startup.getFounder() != null && startup.getFounder().getId().equals(user.getId());
        if (!isAdmin && !isOwner) {
            throw new RuntimeException("Access denied: You do not have permission to manage finances for this startup.");
        }
        return startup;
    }

    private double round2(double val) {
        return Math.round(val * 100.0) / 100.0;
    }

    /**
     * Recomputes all monthly cash flow records, current cash balance, burn rate, and runway
     * from actual income & expense transactions, and syncs key metrics to Startup entity.
     */
    @Transactional
    protected FinancialOverviewDTO computeAndSyncFinancials(Startup startup, String period) {
        List<IncomeTransaction> allIncomes = incomeRepository.findByStartupIdOrderByTransactionDateDesc(startup.getId());
        List<ExpenseTransaction> allExpenses = expenseRepository.findByStartupIdOrderByTransactionDateDesc(startup.getId());

        double initialCash = startup.getInitialCashBalance() != null ? startup.getInitialCashBalance() : 0.0;

        // Collect all months present in transactions (plus current month)
        Set<YearMonth> allMonthsSet = new TreeSet<>();
        for (IncomeTransaction inc : allIncomes) {
            if (inc.getTransactionDate() != null) allMonthsSet.add(YearMonth.from(inc.getTransactionDate()));
        }
        for (ExpenseTransaction exp : allExpenses) {
            if (exp.getTransactionDate() != null) allMonthsSet.add(YearMonth.from(exp.getTransactionDate()));
        }
        YearMonth currentYm = YearMonth.now();
        if (allMonthsSet.isEmpty()) {
            allMonthsSet.add(currentYm);
        }

        // Build full chronological cash flow ledger
        Map<String, Double> monthlyIncomeAll = new TreeMap<>();
        Map<String, Double> monthlyExpenseAll = new TreeMap<>();
        DateTimeFormatter ymFmt = DateTimeFormatter.ofPattern("yyyy-MM");

        for (YearMonth ym : allMonthsSet) {
            String key = ym.format(ymFmt);
            monthlyIncomeAll.put(key, 0.0);
            monthlyExpenseAll.put(key, 0.0);
        }

        for (IncomeTransaction inc : allIncomes) {
            if (inc.getTransactionDate() != null) {
                String key = YearMonth.from(inc.getTransactionDate()).format(ymFmt);
                monthlyIncomeAll.merge(key, inc.getAmount(), Double::sum);
            }
        }
        for (ExpenseTransaction exp : allExpenses) {
            if (exp.getTransactionDate() != null) {
                String key = YearMonth.from(exp.getTransactionDate()).format(ymFmt);
                monthlyExpenseAll.merge(key, exp.getAmount(), Double::sum);
            }
        }

        // Upsert CashFlowRecord snapshots (avoids Hibernate delete-before-insert flush ordering issues)
        Map<String, CashFlowRecord> existingRecords = cashFlowRepository.findByStartupIdOrderByMonthYearAsc(startup.getId())
                .stream()
                .collect(Collectors.toMap(CashFlowRecord::getMonthYear, r -> r, (a, b) -> a));

        double runningBalance = initialCash;
        List<FinancialOverviewDTO.MonthlyFinancialPointDTO> allPoints = new ArrayList<>();

        for (String monthKey : monthlyIncomeAll.keySet()) {
            double rev = monthlyIncomeAll.getOrDefault(monthKey, 0.0);
            double exp = monthlyExpenseAll.getOrDefault(monthKey, 0.0);
            double netFlow = rev - exp;
            double closing = runningBalance + netFlow;

            CashFlowRecord record = existingRecords.getOrDefault(monthKey, new CashFlowRecord());
            record.setStartup(startup);
            record.setMonthYear(monthKey);
            record.setOpeningBalance(round2(runningBalance));
            record.setTotalInflow(round2(rev));
            record.setTotalOutflow(round2(exp));
            record.setNetCashFlow(round2(netFlow));
            record.setClosingBalance(round2(closing));
            record.setUpdatedAt(LocalDateTime.now());
            cashFlowRepository.save(record);

            FinancialOverviewDTO.MonthlyFinancialPointDTO pt = new FinancialOverviewDTO.MonthlyFinancialPointDTO();
            pt.setMonth(monthKey);
            pt.setRevenue(round2(rev));
            pt.setExpenses(round2(exp));
            pt.setNetProfitLoss(round2(netFlow));
            pt.setOpeningBalance(round2(runningBalance));
            pt.setClosingBalance(round2(closing));
            pt.setNetCashFlow(round2(netFlow));
            allPoints.add(pt);

            runningBalance = closing;
        }

        double currentCashBalance = round2(runningBalance);

        // Determine date range filter for KPIs & Category breakdowns
        LocalDate now = LocalDate.now();
        LocalDate filterStart = null;
        String normPeriod = period != null ? period.toUpperCase() : "ALL";
        if ("MONTHLY".equals(normPeriod)) {
            filterStart = now.withDayOfMonth(1);
        } else if ("QUARTERLY".equals(normPeriod)) {
            filterStart = now.minusMonths(2).withDayOfMonth(1);
        } else if ("YEARLY".equals(normPeriod)) {
            filterStart = now.withDayOfYear(1);
        }

        final LocalDate startBoundary = filterStart;
        List<IncomeTransaction> filteredIncomes = allIncomes.stream()
                .filter(i -> startBoundary == null || (i.getTransactionDate() != null && !i.getTransactionDate().isBefore(startBoundary)))
                .collect(Collectors.toList());
        List<ExpenseTransaction> filteredExpenses = allExpenses.stream()
                .filter(e -> startBoundary == null || (e.getTransactionDate() != null && !e.getTransactionDate().isBefore(startBoundary)))
                .collect(Collectors.toList());

        double totalRev = round2(filteredIncomes.stream().mapToDouble(IncomeTransaction::getAmount).sum());
        double totalExp = round2(filteredExpenses.stream().mapToDouble(ExpenseTransaction::getAmount).sum());
        double netProfit = round2(totalRev - totalExp);

        // Filter monthly points for charts
        String startYmKey = startBoundary != null ? YearMonth.from(startBoundary).format(ymFmt) : null;
        List<FinancialOverviewDTO.MonthlyFinancialPointDTO> chartPoints = allPoints.stream()
                .filter(p -> startYmKey == null || p.getMonth().compareTo(startYmKey) >= 0)
                .collect(Collectors.toList());

        // Category breakdowns
        Map<String, Double> expByCat = new LinkedHashMap<>();
        for (ExpenseTransaction e : filteredExpenses) {
            String cat = e.getCategory() != null ? e.getCategory() : "Other";
            expByCat.merge(cat, e.getAmount(), Double::sum);
        }
        expByCat.replaceAll((k, v) -> round2(v));

        Map<String, Double> incByCat = new LinkedHashMap<>();
        for (IncomeTransaction i : filteredIncomes) {
            String cat = i.getCategory() != null ? i.getCategory() : "Other";
            incByCat.merge(cat, i.getAmount(), Double::sum);
        }
        incByCat.replaceAll((k, v) -> round2(v));

        // Latest month burn rate & average monthly burn rate (last up to 3 active months)
        String currentMonthKey = currentYm.format(ymFmt);
        double latestMonthRev = monthlyIncomeAll.getOrDefault(currentMonthKey, 0.0);
        double latestMonthExp = monthlyExpenseAll.getOrDefault(currentMonthKey, 0.0);
        double monthlyBurn = Math.max(0.0, round2(latestMonthExp - latestMonthRev));

        int recentCount = Math.min(3, allPoints.size());
        double sumRecentNetBurn = 0.0;
        for (int i = allPoints.size() - recentCount; i < allPoints.size(); i++) {
            FinancialOverviewDTO.MonthlyFinancialPointDTO p = allPoints.get(i);
            sumRecentNetBurn += (p.getExpenses() - p.getRevenue());
        }
        double avgMonthlyBurn = recentCount > 0 ? Math.max(0.0, round2(sumRecentNetBurn / recentCount)) : 0.0;
        boolean cashFlowPositive = avgMonthlyBurn <= 0.0 && (latestMonthRev >= latestMonthExp);

        Double runwayMonths = null;
        if (avgMonthlyBurn > 0.0) {
            runwayMonths = currentCashBalance > 0 ? round2(currentCashBalance / avgMonthlyBurn) : 0.0;
        }

        // Sync back to Startup entity if transactions exist (preserving manually entered fields if no transactions yet)
        if (!allIncomes.isEmpty() || !allExpenses.isEmpty() || initialCash > 0) {
            double allTimeRev = allIncomes.stream().mapToDouble(IncomeTransaction::getAmount).sum();
            double allTimeExp = allExpenses.stream().mapToDouble(ExpenseTransaction::getAmount).sum();
            startup.setCashBalance(currentCashBalance);
            startup.setMonthlyRevenue(round2(latestMonthRev));
            startup.setMonthlyExpenses(round2(latestMonthExp));
            startup.setMonthlyBurnRate(avgMonthlyBurn);
            startup.setNetProfitLoss(round2(allTimeRev - allTimeExp));
            if (runwayMonths != null) {
                startup.setRunwayMonths((int) Math.round(runwayMonths));
            }
            startup.setBreakEvenStatus(cashFlowPositive ? "Post-Breakeven" : "Pre-Breakeven");
            startupRepository.save(startup);
        }

        FinancialOverviewDTO dto = new FinancialOverviewDTO();
        dto.setStartupId(startup.getId());
        dto.setStartupName(startup.getName());
        dto.setPeriod(normPeriod);
        dto.setTotalRevenue(totalRev);
        dto.setTotalExpenses(totalExp);
        dto.setNetProfitLoss(netProfit);
        dto.setInitialCashBalance(round2(initialCash));
        dto.setCurrentCashBalance(currentCashBalance);
        dto.setLatestMonthRevenue(round2(latestMonthRev));
        dto.setLatestMonthExpenses(round2(latestMonthExp));
        dto.setMonthlyBurnRate(monthlyBurn);
        dto.setAverageMonthlyBurnRate(avgMonthlyBurn);
        dto.setEstimatedRunwayMonths(runwayMonths);
        dto.setCashFlowPositive(cashFlowPositive);
        dto.setMonthlyTrends(chartPoints);
        dto.setExpenseByCategory(expByCat);
        dto.setIncomeByCategory(incByCat);
        return dto;
    }

    @Override
    @Transactional
    public FinancialOverviewDTO getOverview(Long startupId, String period, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(startupId, authEmail);
        return computeAndSyncFinancials(startup, period);
    }

    @Override
    @Transactional
    public FinancialOverviewDTO updateInitialCashBalance(Long startupId, Double initialCashBalance, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(startupId, authEmail);
        if (initialCashBalance == null || initialCashBalance < 0) {
            throw new RuntimeException("Opening cash balance cannot be negative.");
        }
        startup.setInitialCashBalance(round2(initialCashBalance));
        startupRepository.save(startup);
        return computeAndSyncFinancials(startup, "ALL");
    }

    // ==================== INCOME ====================

    private IncomeTransactionDTO toIncomeDTO(IncomeTransaction entity) {
        IncomeTransactionDTO dto = new IncomeTransactionDTO();
        dto.setId(entity.getId());
        dto.setStartupId(entity.getStartup().getId());
        dto.setSource(entity.getSource());
        dto.setCategory(entity.getCategory());
        dto.setAmount(entity.getAmount());
        dto.setTransactionDate(entity.getTransactionDate());
        dto.setDescription(entity.getDescription());
        return dto;
    }

    @Override
    public List<IncomeTransactionDTO> getIncomes(Long startupId, String authEmail) {
        verifyStartupOwnerOrAdmin(startupId, authEmail);
        return incomeRepository.findByStartupIdOrderByTransactionDateDesc(startupId).stream()
                .map(this::toIncomeDTO)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public IncomeTransactionDTO addIncome(IncomeTransactionDTO dto, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(dto.getStartupId(), authEmail);
        validateIncomeDTO(dto);

        IncomeTransaction entity = new IncomeTransaction();
        entity.setStartup(startup);
        entity.setSource(dto.getSource().trim());
        entity.setCategory(dto.getCategory() != null && !dto.getCategory().isBlank() ? dto.getCategory().trim() : "Recurring Revenue");
        entity.setAmount(round2(dto.getAmount()));
        entity.setTransactionDate(dto.getTransactionDate());
        entity.setDescription(dto.getDescription());
        entity.setCreatedAt(LocalDateTime.now());

        IncomeTransaction saved = incomeRepository.save(entity);
        computeAndSyncFinancials(startup, "ALL");
        return toIncomeDTO(saved);
    }

    @Override
    @Transactional
    public IncomeTransactionDTO updateIncome(Long id, IncomeTransactionDTO dto, String authEmail) {
        IncomeTransaction entity = incomeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Income transaction not found"));
        Startup startup = verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);
        validateIncomeDTO(dto);

        entity.setSource(dto.getSource().trim());
        entity.setCategory(dto.getCategory() != null && !dto.getCategory().isBlank() ? dto.getCategory().trim() : "Recurring Revenue");
        entity.setAmount(round2(dto.getAmount()));
        entity.setTransactionDate(dto.getTransactionDate());
        entity.setDescription(dto.getDescription());

        IncomeTransaction saved = incomeRepository.save(entity);
        computeAndSyncFinancials(startup, "ALL");
        return toIncomeDTO(saved);
    }

    @Override
    @Transactional
    public void deleteIncome(Long id, String authEmail) {
        IncomeTransaction entity = incomeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Income transaction not found"));
        Startup startup = verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);
        incomeRepository.delete(entity);
        computeAndSyncFinancials(startup, "ALL");
    }

    private void validateIncomeDTO(IncomeTransactionDTO dto) {
        if (dto.getSource() == null || dto.getSource().trim().isEmpty()) {
            throw new RuntimeException("Revenue source is required.");
        }
        if (dto.getAmount() == null || dto.getAmount() <= 0) {
            throw new RuntimeException("Amount must be greater than zero.");
        }
        if (dto.getTransactionDate() == null) {
            throw new RuntimeException("Transaction date is required.");
        }
    }

    // ==================== EXPENSES ====================

    private ExpenseTransactionDTO toExpenseDTO(ExpenseTransaction entity) {
        ExpenseTransactionDTO dto = new ExpenseTransactionDTO();
        dto.setId(entity.getId());
        dto.setStartupId(entity.getStartup().getId());
        dto.setCategory(entity.getCategory());
        dto.setAmount(entity.getAmount());
        dto.setTransactionDate(entity.getTransactionDate());
        dto.setDescription(entity.getDescription());
        dto.setPaymentMethod(entity.getPaymentMethod());
        dto.setReceiptFileName(entity.getReceiptFileName());
        dto.setHasReceipt(entity.getReceiptFilePath() != null && !entity.getReceiptFilePath().isBlank());
        return dto;
    }

    @Override
    public List<ExpenseTransactionDTO> getExpenses(Long startupId, String authEmail) {
        verifyStartupOwnerOrAdmin(startupId, authEmail);
        return expenseRepository.findByStartupIdOrderByTransactionDateDesc(startupId).stream()
                .map(this::toExpenseDTO)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public ExpenseTransactionDTO addExpense(ExpenseTransactionDTO dto, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(dto.getStartupId(), authEmail);
        validateExpenseDTO(dto);

        ExpenseTransaction entity = new ExpenseTransaction();
        entity.setStartup(startup);
        entity.setCategory(dto.getCategory().trim());
        entity.setAmount(round2(dto.getAmount()));
        entity.setTransactionDate(dto.getTransactionDate());
        entity.setDescription(dto.getDescription());
        entity.setPaymentMethod(dto.getPaymentMethod() != null ? dto.getPaymentMethod() : "Bank Transfer");
        entity.setCreatedAt(LocalDateTime.now());

        ExpenseTransaction saved = expenseRepository.save(entity);
        computeAndSyncFinancials(startup, "ALL");
        return toExpenseDTO(saved);
    }

    @Override
    @Transactional
    public ExpenseTransactionDTO updateExpense(Long id, ExpenseTransactionDTO dto, String authEmail) {
        ExpenseTransaction entity = expenseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Expense transaction not found"));
        Startup startup = verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);
        validateExpenseDTO(dto);

        entity.setCategory(dto.getCategory().trim());
        entity.setAmount(round2(dto.getAmount()));
        entity.setTransactionDate(dto.getTransactionDate());
        entity.setDescription(dto.getDescription());
        entity.setPaymentMethod(dto.getPaymentMethod() != null ? dto.getPaymentMethod() : "Bank Transfer");

        ExpenseTransaction saved = expenseRepository.save(entity);
        computeAndSyncFinancials(startup, "ALL");
        return toExpenseDTO(saved);
    }

    @Override
    @Transactional
    public void deleteExpense(Long id, String authEmail) {
        ExpenseTransaction entity = expenseRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Expense transaction not found"));
        Startup startup = verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);
        if (entity.getReceiptFilePath() != null) {
            try {
                Files.deleteIfExists(Paths.get(entity.getReceiptFilePath()));
            } catch (IOException ignored) {
            }
        }
        expenseRepository.delete(entity);
        computeAndSyncFinancials(startup, "ALL");
    }

    @Override
    @Transactional
    public ExpenseTransactionDTO uploadExpenseReceipt(Long expenseId, MultipartFile file, String authEmail) throws IOException {
        ExpenseTransaction entity = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new RuntimeException("Expense transaction not found"));
        verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);

        if (file == null || file.isEmpty()) {
            throw new RuntimeException("Uploaded receipt file is empty.");
        }
        String originalName = StringUtils.cleanPath(Objects.requireNonNull(file.getOriginalFilename()));
        String lower = originalName.toLowerCase();
        if (!(lower.endsWith(".pdf") || lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp"))) {
            throw new RuntimeException("Only PDF, PNG, JPG, JPEG, and WEBP receipts are supported.");
        }

        Files.createDirectories(receiptStorageLocation);
        String storedName = "exp_" + expenseId + "_" + System.currentTimeMillis() + "_" + originalName.replaceAll("[^a-zA-Z0-9._-]", "_");
        Path targetPath = receiptStorageLocation.resolve(storedName);
        Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);

        entity.setReceiptFileName(originalName);
        entity.setReceiptFilePath(targetPath.toString());
        entity.setReceiptContentType(file.getContentType());

        return toExpenseDTO(expenseRepository.save(entity));
    }

    @Override
    public Resource downloadExpenseReceipt(Long expenseId, String authEmail) throws IOException {
        ExpenseTransaction entity = expenseRepository.findById(expenseId)
                .orElseThrow(() -> new RuntimeException("Expense transaction not found"));
        verifyStartupOwnerOrAdmin(entity.getStartup().getId(), authEmail);

        if (entity.getReceiptFilePath() == null) {
            throw new RuntimeException("No receipt attached to this expense.");
        }
        Path path = Paths.get(entity.getReceiptFilePath()).normalize();
        Resource resource = new UrlResource(path.toUri());
        if (!resource.exists() || !resource.isReadable()) {
            throw new RuntimeException("Receipt file could not be read.");
        }
        return resource;
    }

    private void validateExpenseDTO(ExpenseTransactionDTO dto) {
        if (dto.getCategory() == null || dto.getCategory().trim().isEmpty()) {
            throw new RuntimeException("Expense category is required.");
        }
        if (dto.getAmount() == null || dto.getAmount() <= 0) {
            throw new RuntimeException("Amount must be greater than zero.");
        }
        if (dto.getTransactionDate() == null) {
            throw new RuntimeException("Transaction date is required.");
        }
    }

    // ==================== REPORTS ====================

    private FinancialReportDTO toReportDTO(FinancialReport r) {
        FinancialReportDTO dto = new FinancialReportDTO();
        dto.setId(r.getId());
        dto.setStartupId(r.getStartup().getId());
        dto.setReportType(r.getReportType());
        dto.setPeriodLabel(r.getPeriodLabel());
        dto.setStartDate(r.getStartDate());
        dto.setEndDate(r.getEndDate());
        dto.setTotalRevenue(r.getTotalRevenue());
        dto.setTotalExpenses(r.getTotalExpenses());
        dto.setNetProfitLoss(r.getNetProfitLoss());
        dto.setClosingCashBalance(r.getClosingCashBalance());
        dto.setSummaryJson(r.getSummaryJson());
        dto.setGeneratedAt(r.getGeneratedAt());
        return dto;
    }

    @Override
    public List<FinancialReportDTO> getReports(Long startupId, String authEmail) {
        verifyStartupOwnerOrAdmin(startupId, authEmail);
        return reportRepository.findByStartupIdOrderByGeneratedAtDesc(startupId).stream()
                .map(this::toReportDTO)
                .collect(Collectors.toList());
    }

    @Override
    @Transactional
    public FinancialReportDTO generateReport(Long startupId, String reportType, LocalDate startDate, LocalDate endDate, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(startupId, authEmail);
        LocalDate effectiveStart = startDate != null ? startDate : LocalDate.now().withDayOfYear(1);
        LocalDate effectiveEnd = endDate != null ? endDate : LocalDate.now();

        List<IncomeTransaction> incomes = incomeRepository.findByStartupIdAndTransactionDateBetweenOrderByTransactionDateDesc(
                startupId, effectiveStart, effectiveEnd);
        List<ExpenseTransaction> expenses = expenseRepository.findByStartupIdAndTransactionDateBetweenOrderByTransactionDateDesc(
                startupId, effectiveStart, effectiveEnd);

        double totalRev = round2(incomes.stream().mapToDouble(IncomeTransaction::getAmount).sum());
        double totalExp = round2(expenses.stream().mapToDouble(ExpenseTransaction::getAmount).sum());
        double netPL = round2(totalRev - totalExp);

        FinancialOverviewDTO overview = computeAndSyncFinancials(startup, "ALL");

        Map<String, Double> revByCat = new LinkedHashMap<>();
        incomes.forEach(i -> revByCat.merge(i.getCategory(), i.getAmount(), Double::sum));
        revByCat.replaceAll((k, v) -> round2(v));

        Map<String, Double> expByCat = new LinkedHashMap<>();
        expenses.forEach(e -> expByCat.merge(e.getCategory(), e.getAmount(), Double::sum));
        expByCat.replaceAll((k, v) -> round2(v));

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("startupName", startup.getName());
        summary.put("reportType", reportType);
        summary.put("startDate", effectiveStart.toString());
        summary.put("endDate", effectiveEnd.toString());
        summary.put("totalRevenue", totalRev);
        summary.put("totalExpenses", totalExp);
        summary.put("netProfitLoss", netPL);
        summary.put("closingCashBalance", overview.getCurrentCashBalance());
        summary.put("monthlyBurnRate", overview.getAverageMonthlyBurnRate());
        summary.put("estimatedRunwayMonths", overview.getEstimatedRunwayMonths());
        summary.put("revenueByCategory", revByCat);
        summary.put("expenseByCategory", expByCat);
        summary.put("incomeCount", incomes.size());
        summary.put("expenseCount", expenses.size());
        summary.put("cashFlowMonthly", overview.getMonthlyTrends());

        String summaryJson;
        try {
            summaryJson = objectMapper.writeValueAsString(summary);
        } catch (Exception e) {
            summaryJson = "{}";
        }

        FinancialReport report = new FinancialReport();
        report.setStartup(startup);
        report.setReportType(reportType != null ? reportType : "PROFIT_LOSS");
        report.setPeriodLabel(effectiveStart + " to " + effectiveEnd);
        report.setStartDate(effectiveStart);
        report.setEndDate(effectiveEnd);
        report.setTotalRevenue(totalRev);
        report.setTotalExpenses(totalExp);
        report.setNetProfitLoss(netPL);
        report.setClosingCashBalance(overview.getCurrentCashBalance());
        report.setSummaryJson(summaryJson);
        report.setGeneratedAt(LocalDateTime.now());

        return toReportDTO(reportRepository.save(report));
    }

    // ==================== AI FINANCIAL INSIGHTS ====================

    @Override
    @Transactional
    public Map<String, Object> generateAiFinancialInsights(Long startupId, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(startupId, authEmail);
        FinancialOverviewDTO overview = computeAndSyncFinancials(startup, "ALL");

        List<Map<String, Object>> monthlyHistory = overview.getMonthlyTrends().stream().map(m -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("month", m.getMonth());
            row.put("revenue", m.getRevenue());
            row.put("expenses", m.getExpenses());
            row.put("closing_balance", m.getClosingBalance());
            return row;
        }).collect(Collectors.toList());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("startup_id", startup.getId());
        payload.put("stage", startup.getStage() != null ? startup.getStage() : "IDEA");
        payload.put("current_cash_balance", overview.getCurrentCashBalance());
        payload.put("monthly_history", monthlyHistory);
        payload.put("expense_by_category", overview.getExpenseByCategory());
        payload.put("previous_funding", startup.getPreviousFundingReceived() != null ? startup.getPreviousFundingReceived() : 0.0);

        Map<String, Object> result;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
            ResponseEntity<Map> resp = restTemplate.postForEntity(ML_FINANCIAL_ENDPOINT, entity, Map.class);
            result = resp.getBody();
            if (result == null) {
                result = buildFallbackFinancialInsights(startup, overview);
            }
        } catch (Exception e) {
            result = buildFallbackFinancialInsights(startup, overview);
        }

        // Persist forecast records in DB
        forecastRepository.deleteByStartupId(startupId);
        forecastRepository.flush();
        Object forecastsObj = result.get("forecasts");
        String insightsJsonStr;
        try {
            insightsJsonStr = objectMapper.writeValueAsString(result);
        } catch (Exception ex) {
            insightsJsonStr = "{}";
        }

        String stabilityStatus = String.valueOf(result.getOrDefault("stability_status", "STABLE"));
        double stabilityScore = result.get("stability_score") instanceof Number
                ? ((Number) result.get("stability_score")).doubleValue() : 65.0;
        double confidence = result.get("confidence_score") instanceof Number
                ? ((Number) result.get("confidence_score")).doubleValue() : 0.75;

        if (forecastsObj instanceof List<?>) {
            for (Object item : (List<?>) forecastsObj) {
                if (item instanceof Map<?, ?> fMap) {
                    FinancialForecast ff = new FinancialForecast();
                    ff.setStartup(startup);
                    ff.setForecastMonth(String.valueOf(fMap.get("month")));
                    ff.setPredictedRevenue(toDouble(fMap.get("predicted_revenue")));
                    ff.setPredictedExpenses(toDouble(fMap.get("predicted_expenses")));
                    ff.setPredictedCashBalance(toDouble(fMap.get("predicted_cash_balance")));
                    ff.setPredictedBurnRate(toDouble(fMap.get("predicted_burn_rate")));
                    ff.setPredictedRunwayMonths(fMap.get("predicted_runway_months") instanceof Number
                            ? ((Number) fMap.get("predicted_runway_months")).doubleValue() : null);
                    ff.setStabilityStatus(stabilityStatus);
                    ff.setStabilityScore(stabilityScore);
                    ff.setConfidenceScore(confidence);
                    ff.setInsightsJson(insightsJsonStr);
                    ff.setGeneratedAt(LocalDateTime.now());
                    forecastRepository.save(ff);
                }
            }
        }

        return result;
    }

    @Override
    public Map<String, Object> getSavedAiFinancialInsights(Long startupId, String authEmail) {
        verifyStartupOwnerOrAdmin(startupId, authEmail);
        List<FinancialForecast> list = forecastRepository.findByStartupIdOrderByForecastMonthAsc(startupId);
        if (list.isEmpty()) {
            return Map.of("hasInsights", false);
        }
        String raw = list.get(0).getInsightsJson();
        try {
            Map<String, Object> parsed = objectMapper.readValue(raw, new TypeReference<Map<String, Object>>() {});
            parsed.put("hasInsights", true);
            parsed.put("generatedAt", list.get(0).getGeneratedAt().toString());
            return parsed;
        } catch (Exception e) {
            return Map.of("hasInsights", false);
        }
    }

    private double toDouble(Object o) {
        return o instanceof Number ? round2(((Number) o).doubleValue()) : 0.0;
    }

    private Map<String, Object> buildFallbackFinancialInsights(Startup startup, FinancialOverviewDTO overview) {
        List<FinancialOverviewDTO.MonthlyFinancialPointDTO> trends = overview.getMonthlyTrends();
        int n = trends.size();

        double avgRev = n > 0 ? trends.stream().mapToDouble(FinancialOverviewDTO.MonthlyFinancialPointDTO::getRevenue).average().orElse(0) : 0;
        double avgExp = n > 0 ? trends.stream().mapToDouble(FinancialOverviewDTO.MonthlyFinancialPointDTO::getExpenses).average().orElse(0) : 0;

        // Simple linear trend factor if >= 2 months
        double revSlope = 0.0;
        double expSlope = 0.0;
        if (n >= 2) {
            revSlope = (trends.get(n - 1).getRevenue() - trends.get(0).getRevenue()) / (n - 1);
            expSlope = (trends.get(n - 1).getExpenses() - trends.get(0).getExpenses()) / (n - 1);
        }

        List<Map<String, Object>> forecasts = new ArrayList<>();
        YearMonth lastYm = n > 0 ? YearMonth.parse(trends.get(n - 1).getMonth()) : YearMonth.now();
        double projectedCash = overview.getCurrentCashBalance();

        for (int i = 1; i <= 3; i++) {
            YearMonth nextYm = lastYm.plusMonths(i);
            double predRev = Math.max(0.0, round2(avgRev + revSlope * i * 0.5));
            double predExp = Math.max(0.0, round2(avgExp + expSlope * i * 0.5));
            double predBurn = Math.max(0.0, round2(predExp - predRev));
            projectedCash = round2(projectedCash + (predRev - predExp));
            Double predRunway = predBurn > 0 ? (projectedCash > 0 ? round2(projectedCash / predBurn) : 0.0) : null;

            Map<String, Object> f = new LinkedHashMap<>();
            f.put("month", nextYm.toString());
            f.put("predicted_revenue", predRev);
            f.put("predicted_expenses", predExp);
            f.put("predicted_cash_balance", projectedCash);
            f.put("predicted_burn_rate", predBurn);
            f.put("predicted_runway_months", predRunway);
            f.put("is_forecast", true);
            forecasts.add(f);
        }

        List<String> anomalies = new ArrayList<>();
        List<String> recommendations = new ArrayList<>();
        List<String> explanations = new ArrayList<>();

        double totalExp = overview.getTotalExpenses();
        for (Map.Entry<String, Double> entry : overview.getExpenseByCategory().entrySet()) {
            if (totalExp > 0 && (entry.getValue() / totalExp) > 0.45) {
                anomalies.add("High concentration in " + entry.getKey() + " (" + Math.round((entry.getValue() / totalExp) * 100) + "% of total expenses).");
                recommendations.add("Review " + entry.getKey() + " budget allocation to reduce single-category burn dependency.");
            }
        }
        if (expSlope > 0 && n >= 2) {
            anomalies.add("Upward expense trend detected (+₹" + round2(expSlope) + "/month average growth).");
        }

        String stabilityStatus = "STABLE";
        double stabilityScore = 70.0;
        Double runway = overview.getEstimatedRunwayMonths();
        if (overview.isCashFlowPositive()) {
            stabilityStatus = "HEALTHY";
            stabilityScore = 88.0;
            explanations.add("Positive net cash flow: monthly revenue covers operating expenses.");
        } else if (runway != null && runway < 3.0) {
            stabilityStatus = "CRITICAL";
            stabilityScore = 32.0;
            anomalies.add("Cash shortage alert: estimated runway is under 3 months (" + runway + " months).");
            recommendations.add("Prioritize immediate bridge funding or reduce non-essential operating burn by 25%.");
        } else if (runway != null && runway < 6.0) {
            stabilityStatus = "WATCH";
            stabilityScore = 54.0;
            recommendations.add("Runway is " + runway + " months. Begin fundraising preparations 3–4 months ahead.");
        } else {
            explanations.add("Cash reserves provide a comfortable operating cushion relative to current burn.");
        }

        if (recommendations.isEmpty()) {
            recommendations.add("Maintain current cost discipline while tracking monthly recurring revenue growth.");
        }
        if (anomalies.isEmpty()) {
            anomalies.add("No unusual spending spikes detected in recorded transactions.");
        }

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("startup_id", startup.getId());
        resp.put("engine", "SpringBoot_Statistical_Fallback");
        resp.put("stability_status", stabilityStatus);
        resp.put("stability_score", stabilityScore);
        resp.put("confidence_score", n >= 3 ? 0.82 : 0.65);
        resp.put("forecasts", forecasts);
        resp.put("anomalies", anomalies);
        resp.put("recommendations", recommendations);
        resp.put("explanations", explanations);
        resp.put("hasInsights", true);
        return resp;
    }

    // ==================== INVESTOR SHARING PERMISSIONS ====================

    private FinancialSharingPermissionDTO toPermissionDTO(Long startupId, FinancialSharingPermission p) {
        FinancialSharingPermissionDTO dto = new FinancialSharingPermissionDTO();
        dto.setStartupId(startupId);
        if (p != null) {
            dto.setShareRevenueSummary(p.isShareRevenueSummary());
            dto.setShareExpenseBreakdown(p.isShareExpenseBreakdown());
            dto.setShareCashFlowAndRunway(p.isShareCashFlowAndRunway());
            dto.setShareProfitLoss(p.isShareProfitLoss());
            dto.setShareAiHealthInsights(p.isShareAiHealthInsights());
            dto.setAllowReportDownload(p.isAllowReportDownload());
        }
        return dto;
    }

    @Override
    public FinancialSharingPermissionDTO getSharingPermissions(Long startupId, String authEmail) {
        verifyStartupOwnerOrAdmin(startupId, authEmail);
        FinancialSharingPermission perm = sharingRepository.findByStartupId(startupId).orElse(null);
        return toPermissionDTO(startupId, perm);
    }

    @Override
    @Transactional
    public FinancialSharingPermissionDTO updateSharingPermissions(Long startupId, FinancialSharingPermissionDTO dto, String authEmail) {
        Startup startup = verifyStartupOwnerOrAdmin(startupId, authEmail);
        FinancialSharingPermission perm = sharingRepository.findByStartupId(startupId)
                .orElseGet(() -> {
                    FinancialSharingPermission p = new FinancialSharingPermission();
                    p.setStartup(startup);
                    return p;
                });

        perm.setShareRevenueSummary(dto.isShareRevenueSummary());
        perm.setShareExpenseBreakdown(dto.isShareExpenseBreakdown());
        perm.setShareCashFlowAndRunway(dto.isShareCashFlowAndRunway());
        perm.setShareProfitLoss(dto.isShareProfitLoss());
        perm.setShareAiHealthInsights(dto.isShareAiHealthInsights());
        perm.setAllowReportDownload(dto.isAllowReportDownload());
        perm.setUpdatedAt(LocalDateTime.now());

        return toPermissionDTO(startupId, sharingRepository.save(perm));
    }

    @Override
    public Map<String, Object> getInvestorAuthorizedSummary(Long startupId, String authEmail) {
        getAuthenticatedUser(authEmail); // Ensure valid authenticated user
        Startup startup = startupRepository.findById(startupId)
                .orElseThrow(() -> new RuntimeException("Startup not found"));

        FinancialSharingPermission perm = sharingRepository.findByStartupId(startupId).orElse(null);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("startupId", startupId);
        result.put("startupName", startup.getName());

        if (perm == null || (!perm.isShareRevenueSummary() && !perm.isShareExpenseBreakdown()
                && !perm.isShareCashFlowAndRunway() && !perm.isShareProfitLoss() && !perm.isShareAiHealthInsights())) {
            result.put("authorized", false);
            result.put("message", "This startup has kept its detailed financial management metrics private.");
            return result;
        }

        result.put("authorized", true);
        FinancialOverviewDTO overview = computeAndSyncFinancials(startup, "ALL");

        if (perm.isShareRevenueSummary()) {
            result.put("totalRevenue", overview.getTotalRevenue());
            result.put("latestMonthRevenue", overview.getLatestMonthRevenue());
            result.put("incomeByCategory", overview.getIncomeByCategory());
        }
        if (perm.isShareExpenseBreakdown()) {
            result.put("totalExpenses", overview.getTotalExpenses());
            result.put("latestMonthExpenses", overview.getLatestMonthExpenses());
            result.put("expenseByCategory", overview.getExpenseByCategory());
        }
        if (perm.isShareCashFlowAndRunway()) {
            result.put("currentCashBalance", overview.getCurrentCashBalance());
            result.put("averageMonthlyBurnRate", overview.getAverageMonthlyBurnRate());
            result.put("estimatedRunwayMonths", overview.getEstimatedRunwayMonths());
            result.put("cashFlowPositive", overview.isCashFlowPositive());
        }
        if (perm.isShareProfitLoss()) {
            result.put("netProfitLoss", overview.getNetProfitLoss());
        }
        if (perm.isShareAiHealthInsights()) {
            List<FinancialForecast> forecasts = forecastRepository.findByStartupIdOrderByForecastMonthAsc(startupId);
            if (!forecasts.isEmpty()) {
                result.put("stabilityStatus", forecasts.get(0).getStabilityStatus());
                result.put("stabilityScore", forecasts.get(0).getStabilityScore());
            }
        }
        result.put("allowReportDownload", perm.isAllowReportDownload());
        // Private transactions & receipts are NEVER exposed to investors
        return result;
    }
}
