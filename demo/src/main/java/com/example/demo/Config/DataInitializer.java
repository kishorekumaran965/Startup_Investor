package com.example.demo.Config;

import com.example.demo.Entity.*;
import com.example.demo.Repositary.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepositary userRepositary;
    private final StartupRepositary startupRepository;
    private final CapTableRepositary capTableRepository;
    private final IncomeTransactionRepositary incomeRepository;
    private final ExpenseTransactionRepositary expenseRepository;
    private final FinancialSharingPermissionRepositary sharingRepository;
    private final StartupFinancialRecordRepositary financialRecordRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) throws Exception {
        User admin;
        if (userRepositary.findByEmail("admin@miniproject.com").isEmpty()) {
            admin = new User();
            admin.setName("System Admin");
            admin.setEmail("admin@miniproject.com");
            admin.setPassword(passwordEncoder.encode("admin123"));
            admin.setRole(Role.ADMIN);
            admin = userRepositary.save(admin);
            System.out.println("✅ Default Admin User created: admin@miniproject.com / admin123");
        } else {
            admin = userRepositary.findByEmail("admin@miniproject.com").get();
            System.out.println("✅ Admin User already exists.");
        }

        // Create sample founder user if none exists
        User founder;
        if (userRepositary.findByEmail("founder@miniproject.com").isEmpty()) {
            founder = new User();
            founder.setName("Arjun Mehta");
            founder.setEmail("founder@miniproject.com");
            founder.setPassword(passwordEncoder.encode("founder123"));
            founder.setRole(Role.STARTUP);
            founder = userRepositary.save(founder);
            System.out.println("✅ Sample Founder created: founder@miniproject.com / founder123");
        } else {
            founder = userRepositary.findByEmail("founder@miniproject.com").get();
        }

        // Seed diverse sample startups if repository is empty
        if (startupRepository.count() == 0) {
            seedSampleStartups(founder);
            System.out.println("✅ Sample Startups successfully seeded for ecosystem exploration.");
        }

        // Create sample investor user if none exists
        if (userRepositary.findByEmail("investor@miniproject.com").isEmpty()) {
            User investor = new User();
            investor.setName("Priya Sharma");
            investor.setEmail("investor@miniproject.com");
            investor.setPassword(passwordEncoder.encode("investor123"));
            investor.setRole(Role.INVESTOR);
            userRepositary.save(investor);
            System.out.println("✅ Sample Investor created: investor@miniproject.com / investor123");
        }

        // Seed 6 months of realistic financial test data if no transactions exist yet
        if (incomeRepository.count() == 0 && expenseRepository.count() == 0) {
            seedSampleFinancialData();
        }

        // Seed monthly StartupFinancialRecord history for Financial Health & Bankruptcy Risk Prediction
        if (financialRecordRepository.count() == 0) {
            seedSampleFinancialHealthRecords();
        }
    }

    private void seedSampleFinancialHealthRecords() {
        List<Startup> allStartups = startupRepository.findAll();
        if (allStartups.isEmpty()) return;

        Startup primary = allStartups.get(0); // PayPulse Analytics (Healthy/Stable growing SaaS)
        java.time.YearMonth currentYm = java.time.YearMonth.now();
        double[] revs = {150000, 170000, 210000, 225000, 272000, 320000};
        double[] opexs = {248000, 258000, 283000, 302000, 327000, 354000};
        double[] cashBals = {1152000, 1064000, 991000, 914000, 859000, 825000};

        for (int i = 5; i >= 0; i--) {
            int idx = 5 - i;
            String ym = currentYm.minusMonths(i).toString();
            double rev = revs[idx];
            double opex = opexs[idx];
            double cogs = (double) Math.round(rev * 0.24);
            double otherOpex = Math.max(0.0, opex - cogs);
            double burn = Math.max(0.0, opex - rev);
            double cash = cashBals[idx];

            StartupFinancialRecord rec = new StartupFinancialRecord();
            rec.setStartup(primary);
            rec.setRecordMonth(ym);
            rec.setMonthlyRevenue(rev);
            rec.setAnnualRevenue(rev * 12.0);
            rec.setMonthlyOperatingExpenses(opex);
            rec.setCogs(cogs);
            rec.setOtherOperatingExpenses(otherOpex);
            rec.setCurrentCashBalance(cash);
            rec.setMonthlyCashBurnRate(burn);
            rec.setMonthlyCashInflow(rev);
            rec.setMonthlyCashOutflow(opex);
            rec.setTotalOutstandingDebt(180000.0);
            rec.setShortTermLiabilities(75000.0);
            rec.setLongTermLiabilities(105000.0);
            rec.setAccountsPayable(42000.0);
            rec.setAccountsReceivable(95000.0);
            rec.setCurrentAssets(cash + 95000.0);
            rec.setTotalAssets(cash + 420000.0);
            rec.setGrossProfitMargin(76.0);
            rec.setNetProfitMargin(Math.round(((rev - opex) / rev) * 10000.0) / 100.0);
            rec.setEbitda(rev - opex + 12000.0);
            rec.setNotes("Seeded monthly financial statement");
            financialRecordRepository.save(rec);
        }

        if (allStartups.size() > 1) {
            Startup second = allStartups.get(1); // NeuroDiagnostic AI (Higher burn, vulnerable runway)
            for (int i = 2; i >= 0; i--) {
                int idx = 2 - i;
                String ym = currentYm.minusMonths(i).toString();
                double rev = 45000.0 + idx * 15000.0;
                double opex = 110000.0 + idx * 20000.0;
                double cash = 380000.0 - idx * 70000.0;

                StartupFinancialRecord rec = new StartupFinancialRecord();
                rec.setStartup(second);
                rec.setRecordMonth(ym);
                rec.setMonthlyRevenue(rev);
                rec.setAnnualRevenue(rev * 12.0);
                rec.setMonthlyOperatingExpenses(opex);
                rec.setCogs((double) Math.round(rev * 0.42));
                rec.setOtherOperatingExpenses(Math.max(0.0, opex - rev * 0.42));
                rec.setCurrentCashBalance(cash);
                rec.setMonthlyCashBurnRate(Math.max(0.0, opex - rev));
                rec.setMonthlyCashInflow(rev);
                rec.setMonthlyCashOutflow(opex);
                rec.setTotalOutstandingDebt(420000.0);
                rec.setShortTermLiabilities(240000.0);
                rec.setLongTermLiabilities(180000.0);
                rec.setAccountsPayable(95000.0);
                rec.setAccountsReceivable(110000.0);
                rec.setCurrentAssets(cash + 110000.0);
                rec.setTotalAssets(cash + 220000.0);
                rec.setGrossProfitMargin(58.0);
                rec.setNetProfitMargin(Math.round(((rev - opex) / rev) * 10000.0) / 100.0);
                rec.setEbitda(rev - opex);
                rec.setNotes("Seeded R&D burn profile");
                financialRecordRepository.save(rec);
            }
        }
        System.out.println("✅ Sample StartupFinancialRecord history seeded for Financial Intelligence.");
    }

    private void seedSampleFinancialData() {
        List<Startup> allStartups = startupRepository.findAll();
        if (allStartups.isEmpty()) return;

        // Seed rich 6-month ledger for the first startup (e.g. PayPulse Analytics)
        Startup primary = allStartups.get(0);
        primary.setInitialCashBalance(1250000.0); // ₹12.5L opening seed reserve
        startupRepository.save(primary);

        LocalDate today = LocalDate.now();
        double[] monthlySaasRev = {115000, 142000, 168000, 195000, 224000, 265000};
        double[] monthlyConsultRev = {35000, 28000, 42000, 30000, 48000, 55000};

        double[] salaries = {160000, 160000, 185000, 185000, 210000, 210000};
        double[] infra = {28000, 31000, 34000, 36000, 41000, 44000};
        double[] marketing = {35000, 42000, 38000, 55000, 48000, 72000};
        double[] rentOps = {25000, 25000, 26000, 26000, 28000, 28000};

        for (int i = 5; i >= 0; i--) {
            int idx = 5 - i;
            LocalDate baseMonth = today.minusMonths(i).withDayOfMonth(5);

            addSampleIncome(primary, "Enterprise SaaS Subscriptions", "Recurring Revenue", monthlySaasRev[idx], baseMonth, "Monthly recurring B2B SaaS billing");
            addSampleIncome(primary, "API Integration & Onboarding", "Services & Consulting", monthlyConsultRev[idx], baseMonth.plusDays(10), "Custom SME onboarding fee");

            addSampleExpense(primary, "Salaries", salaries[idx], baseMonth.plusDays(1), "Bank Transfer", "Core engineering & product payroll");
            addSampleExpense(primary, "Infrastructure", infra[idx], baseMonth.plusDays(6), "Corporate Card", "AWS cloud servers & managed databases");
            addSampleExpense(primary, "Marketing", marketing[idx], baseMonth.plusDays(12), "Corporate Card", "LinkedIn B2B campaigns & growth");
            addSampleExpense(primary, "Rent", rentOps[idx], baseMonth.plusDays(15), "Auto-Debit", "Co-working office & utilities");
        }

        // Enable investor sharing for primary startup so investor view can also be tested immediately
        if (sharingRepository.findByStartupId(primary.getId()).isEmpty()) {
            FinancialSharingPermission perm = new FinancialSharingPermission();
            perm.setStartup(primary);
            perm.setShareRevenueSummary(true);
            perm.setShareExpenseBreakdown(true);
            perm.setShareCashFlowAndRunway(true);
            perm.setShareProfitLoss(true);
            perm.setShareAiHealthInsights(true);
            perm.setAllowReportDownload(false);
            perm.setUpdatedAt(LocalDateTime.now());
            sharingRepository.save(perm);
        }

        // Seed smaller 3-month ledger for second startup if present
        if (allStartups.size() > 1) {
            Startup second = allStartups.get(1);
            second.setInitialCashBalance(600000.0);
            startupRepository.save(second);

            for (int i = 2; i >= 0; i--) {
                LocalDate d = today.minusMonths(i).withDayOfMonth(7);
                addSampleIncome(second, "Hospital Pilot License", "Recurring Revenue", 45000.0 + (2 - i) * 15000.0, d, "Clinical pilot subscription");
                addSampleExpense(second, "Development", 85000.0, d.plusDays(2), "Bank Transfer", "ML model annotation & R&D");
                addSampleExpense(second, "Infrastructure", 22000.0, d.plusDays(8), "Corporate Card", "GPU training cluster");
            }
        }

        System.out.println("✅ Sample Financial Management test data seeded.");
    }

    private void addSampleIncome(Startup startup, String source, String category, Double amount, LocalDate date, String desc) {
        IncomeTransaction inc = new IncomeTransaction();
        inc.setStartup(startup);
        inc.setSource(source);
        inc.setCategory(category);
        inc.setAmount(amount);
        inc.setTransactionDate(date);
        inc.setDescription(desc);
        inc.setCreatedAt(LocalDateTime.now());
        incomeRepository.save(inc);
    }

    private void addSampleExpense(Startup startup, String category, Double amount, LocalDate date, String paymentMethod, String desc) {
        ExpenseTransaction exp = new ExpenseTransaction();
        exp.setStartup(startup);
        exp.setCategory(category);
        exp.setAmount(amount);
        exp.setTransactionDate(date);
        exp.setPaymentMethod(paymentMethod);
        exp.setDescription(desc);
        exp.setCreatedAt(LocalDateTime.now());
        expenseRepository.save(exp);
    }

    private void seedSampleStartups(User founder) {
        // Startup 1: FinTech
        createStartup(
            "PayPulse Analytics",
            "Next-generation B2B automated cash-flow forecasting and cross-border API payments platform for SMEs.",
            "Finance", "GROWTH", 350000.0, 5000000.0, 15.0,
            240000.0, 45.0, -10000.0, 280000.0, 9000.0, 24, 150000.0,
            "HIGH_POTENTIAL", 88.0, founder
        );

        // Startup 2: AI / Healthcare
        createStartup(
            "NeuroDiagnostic AI",
            "Deep-learning computer vision platform analyzing MRI scans for early detection of neurological disorders.",
            "Healthcare", "MVP", 500000.0, 4000000.0, 12.5,
            60000.0, 80.0, -25000.0, 180000.0, 12000.0, 14, 80000.0,
            "HIGH_POTENTIAL", 82.0, founder
        );

        // Startup 3: Technology / SaaS
        createStartup(
            "CloudMesh Security",
            "Zero-trust continuous identity authentication and cloud perimeter defense for hybrid engineering teams.",
            "Technology", "SCALING", 1200000.0, 15000000.0, 8.0,
            1400000.0, 55.0, 120000.0, 900000.0, 15000.0, 36, 1000000.0,
            "HIGH_POTENTIAL", 92.0, founder
        );

        // Startup 4: Sustainability / CleanTech
        createStartup(
            "EcoGrid Smart Storage",
            "Distributed AI-managed battery energy storage systems for commercial solar microgrids and smart buildings.",
            "Sustainability", "MVP", 300000.0, 3000000.0, 10.0,
            40000.0, 20.0, -12000.0, 95000.0, 8000.0, 11, 50000.0,
            "MODERATE_POTENTIAL", 64.0, founder
        );

        // Startup 5: Education
        createStartup(
            "SkillForge VR",
            "Immersive virtual reality vocational training simulators for industrial manufacturing and robotics.",
            "Education", "IDEA", 150000.0, 1500000.0, 10.0,
            0.0, 0.0, -4000.0, 35000.0, 3500.0, 10, 0.0,
            "MODERATE_POTENTIAL", 52.0, founder
        );
    }

    private void createStartup(
        String name, String desc, String sector, String stage, Double goal, Double val, Double equity,
        Double rev, Double growth, Double netProfit, Double cash, Double burn, Integer runway, Double raised,
        String tier, Double score, User founder
    ) {
        Startup s = new Startup();
        s.setName(name);
        s.setDescription(desc);
        s.setSector(sector);
        s.setStage(stage);
        s.setFundingGoal(goal);
        s.setCompanyValuation(val);
        s.setAvailableEquity(100.0 - equity);
        s.setAnnualRevenue(rev);
        s.setAnnualRevenueGrowth(growth);
        s.setNetProfitLoss(netProfit);
        s.setCashBalance(cash);
        s.setMonthlyBurnRate(burn);
        s.setRunwayMonths(runway);
        s.setTotalFundingRaised(raised);
        s.setInvestmentPotentialTier(tier);
        s.setInvestmentPotentialScore(score);
        s.setFounder(founder);

        Startup saved = startupRepository.save(s);

        CapTableEntry founderEntry = new CapTableEntry();
        founderEntry.setStartup(saved);
        founderEntry.setOwnerName(founder.getName());
        founderEntry.setOwnerUser(founder);
        founderEntry.setOwnerType("FOUNDER");
        founderEntry.setShares(saved.getTotalAuthorizedShares());
        founderEntry.setOwnershipPercentage(100.0 - equity);
        capTableRepository.save(founderEntry);
    }
}

