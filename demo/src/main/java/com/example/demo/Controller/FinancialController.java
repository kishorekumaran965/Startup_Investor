package com.example.demo.Controller;

import com.example.demo.DTO.*;
import com.example.demo.Service.FinancialService;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/financial")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class FinancialController {

    private final FinancialService financialService;

    @GetMapping("/overview/{startupId}")
    public ResponseEntity<FinancialOverviewDTO> getOverview(
            @PathVariable Long startupId,
            @RequestParam(defaultValue = "ALL") String period,
            Authentication auth) {
        return ResponseEntity.ok(financialService.getOverview(startupId, period, auth.getName()));
    }

    @PutMapping("/opening-balance/{startupId}")
    public ResponseEntity<FinancialOverviewDTO> updateOpeningBalance(
            @PathVariable Long startupId,
            @RequestBody Map<String, Double> body,
            Authentication auth) {
        Double initialBalance = body.get("initialCashBalance");
        return ResponseEntity.ok(financialService.updateInitialCashBalance(startupId, initialBalance, auth.getName()));
    }

    // ==================== INCOME ====================

    @GetMapping("/income/{startupId}")
    public ResponseEntity<List<IncomeTransactionDTO>> getIncomes(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getIncomes(startupId, auth.getName()));
    }

    @PostMapping("/income")
    public ResponseEntity<IncomeTransactionDTO> addIncome(@RequestBody IncomeTransactionDTO dto, Authentication auth) {
        return ResponseEntity.ok(financialService.addIncome(dto, auth.getName()));
    }

    @PutMapping("/income/{id}")
    public ResponseEntity<IncomeTransactionDTO> updateIncome(
            @PathVariable Long id,
            @RequestBody IncomeTransactionDTO dto,
            Authentication auth) {
        return ResponseEntity.ok(financialService.updateIncome(id, dto, auth.getName()));
    }

    @DeleteMapping("/income/{id}")
    public ResponseEntity<Void> deleteIncome(@PathVariable Long id, Authentication auth) {
        financialService.deleteIncome(id, auth.getName());
        return ResponseEntity.noContent().build();
    }

    // ==================== EXPENSES ====================

    @GetMapping("/expenses/{startupId}")
    public ResponseEntity<List<ExpenseTransactionDTO>> getExpenses(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getExpenses(startupId, auth.getName()));
    }

    @PostMapping("/expenses")
    public ResponseEntity<ExpenseTransactionDTO> addExpense(@RequestBody ExpenseTransactionDTO dto, Authentication auth) {
        return ResponseEntity.ok(financialService.addExpense(dto, auth.getName()));
    }

    @PutMapping("/expenses/{id}")
    public ResponseEntity<ExpenseTransactionDTO> updateExpense(
            @PathVariable Long id,
            @RequestBody ExpenseTransactionDTO dto,
            Authentication auth) {
        return ResponseEntity.ok(financialService.updateExpense(id, dto, auth.getName()));
    }

    @DeleteMapping("/expenses/{id}")
    public ResponseEntity<Void> deleteExpense(@PathVariable Long id, Authentication auth) {
        financialService.deleteExpense(id, auth.getName());
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/expenses/{expenseId}/receipt", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ExpenseTransactionDTO> uploadReceipt(
            @PathVariable Long expenseId,
            @RequestParam("file") MultipartFile file,
            Authentication auth) throws IOException {
        return ResponseEntity.ok(financialService.uploadExpenseReceipt(expenseId, file, auth.getName()));
    }

    @GetMapping("/expenses/{expenseId}/receipt")
    public ResponseEntity<Resource> downloadReceipt(@PathVariable Long expenseId, Authentication auth) throws IOException {
        Resource resource = financialService.downloadExpenseReceipt(expenseId, auth.getName());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + resource.getFilename() + "\"")
                .body(resource);
    }

    // ==================== REPORTS ====================

    @GetMapping("/reports/{startupId}")
    public ResponseEntity<List<FinancialReportDTO>> getReports(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getReports(startupId, auth.getName()));
    }

    @PostMapping("/reports/generate/{startupId}")
    public ResponseEntity<FinancialReportDTO> generateReport(
            @PathVariable Long startupId,
            @RequestParam(defaultValue = "PROFIT_LOSS") String reportType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            Authentication auth) {
        return ResponseEntity.ok(financialService.generateReport(startupId, reportType, startDate, endDate, auth.getName()));
    }

    // ==================== AI FINANCIAL INSIGHTS ====================

    @PostMapping("/ai-insights/{startupId}")
    public ResponseEntity<Map<String, Object>> generateAiInsights(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.generateAiFinancialInsights(startupId, auth.getName()));
    }

    @GetMapping("/ai-insights/{startupId}")
    public ResponseEntity<Map<String, Object>> getSavedAiInsights(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getSavedAiFinancialInsights(startupId, auth.getName()));
    }

    // ==================== INVESTOR SHARING PERMISSIONS ====================

    @GetMapping("/sharing/{startupId}")
    public ResponseEntity<FinancialSharingPermissionDTO> getSharingPermissions(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getSharingPermissions(startupId, auth.getName()));
    }

    @PutMapping("/sharing/{startupId}")
    public ResponseEntity<FinancialSharingPermissionDTO> updateSharingPermissions(
            @PathVariable Long startupId,
            @RequestBody FinancialSharingPermissionDTO dto,
            Authentication auth) {
        return ResponseEntity.ok(financialService.updateSharingPermissions(startupId, dto, auth.getName()));
    }

    @GetMapping("/investor-summary/{startupId}")
    public ResponseEntity<Map<String, Object>> getInvestorSummary(@PathVariable Long startupId, Authentication auth) {
        return ResponseEntity.ok(financialService.getInvestorAuthorizedSummary(startupId, auth.getName()));
    }
}
