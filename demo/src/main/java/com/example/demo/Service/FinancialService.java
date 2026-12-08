package com.example.demo.Service;

import com.example.demo.DTO.*;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public interface FinancialService {

    FinancialOverviewDTO getOverview(Long startupId, String period, String authEmail);

    FinancialOverviewDTO updateInitialCashBalance(Long startupId, Double initialCashBalance, String authEmail);

    // Income
    List<IncomeTransactionDTO> getIncomes(Long startupId, String authEmail);
    IncomeTransactionDTO addIncome(IncomeTransactionDTO dto, String authEmail);
    IncomeTransactionDTO updateIncome(Long id, IncomeTransactionDTO dto, String authEmail);
    void deleteIncome(Long id, String authEmail);

    // Expenses
    List<ExpenseTransactionDTO> getExpenses(Long startupId, String authEmail);
    ExpenseTransactionDTO addExpense(ExpenseTransactionDTO dto, String authEmail);
    ExpenseTransactionDTO updateExpense(Long id, ExpenseTransactionDTO dto, String authEmail);
    void deleteExpense(Long id, String authEmail);
    ExpenseTransactionDTO uploadExpenseReceipt(Long expenseId, MultipartFile file, String authEmail) throws IOException;
    Resource downloadExpenseReceipt(Long expenseId, String authEmail) throws IOException;

    // Reports
    List<FinancialReportDTO> getReports(Long startupId, String authEmail);
    FinancialReportDTO generateReport(Long startupId, String reportType, LocalDate startDate, LocalDate endDate, String authEmail);

    // AI Financial Insights
    Map<String, Object> generateAiFinancialInsights(Long startupId, String authEmail);
    Map<String, Object> getSavedAiFinancialInsights(Long startupId, String authEmail);

    // Investor Sharing Permissions
    FinancialSharingPermissionDTO getSharingPermissions(Long startupId, String authEmail);
    FinancialSharingPermissionDTO updateSharingPermissions(Long startupId, FinancialSharingPermissionDTO dto, String authEmail);
    Map<String, Object> getInvestorAuthorizedSummary(Long startupId, String authEmail);
}
