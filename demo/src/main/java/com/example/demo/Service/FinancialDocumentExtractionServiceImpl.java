package com.example.demo.Service;

import com.example.demo.DTO.ExtractionApprovalRequestDTO;
import com.example.demo.Entity.*;
import com.example.demo.Repositary.*;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FinancialDocumentExtractionServiceImpl implements FinancialDocumentExtractionService {

    private final StartupRepositary startupRepository;
    private final UserRepositary userRepository;
    private final FinancialDocumentRepositary documentRepository;
    private final DocumentExtractionRepositary extractionRepository;
    private final ExtractedFinancialDataRepositary extractedDataRepository;
    private final FinancialDataSourceRepositary dataSourceRepository;
    private final FinancialDataApprovalRepositary approvalRepository;
    private final StartupFinancialRecordRepositary financialRecordRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final RestTemplate restTemplate = new RestTemplate();
    private static final String ML_EXTRACT_URL = "http://localhost:8000/v1/financial-documents/extract";

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            ".pdf", ".xlsx", ".xls", ".csv", ".docx", ".png", ".jpg", ".jpeg"
    );
    private static final long MAX_FILE_SIZE = 25L * 1024L * 1024L; // 25 MB

    private User getAuthUser(String authEmail) {
        return userRepository.findByEmail(authEmail)
                .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
    }

    private Startup verifyAccess(Long startupId, String authEmail) {
        User user = getAuthUser(authEmail);
        Startup startup = startupRepository.findById(startupId)
                .orElseThrow(() -> new RuntimeException("Startup not found with ID: " + startupId));
        boolean isAdmin = "ADMIN".equalsIgnoreCase(user.getRole().name());
        boolean isOwner = startup.getFounder() != null && startup.getFounder().getId().equals(user.getId());
        if (!isAdmin && !isOwner) {
            throw new RuntimeException("Access denied: You are not authorized to access documents for this startup.");
        }
        return startup;
    }

    private String sha256(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(bytes);
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return UUID.randomUUID().toString();
        }
    }

    @Override
    @Transactional
    @SuppressWarnings("unchecked")
    public Map<String, Object> uploadAndExtract(Long startupId, List<MultipartFile> files, String authEmail) throws IOException {
        Startup startup = verifyAccess(startupId, authEmail);
        if (files == null || files.isEmpty()) {
            throw new RuntimeException("Please select at least one financial document to upload.");
        }

        Path storageDir = Paths.get("uploads/financial_docs", String.valueOf(startupId)).toAbsolutePath().normalize();
        Files.createDirectories(storageDir);

        List<FinancialDocument> savedDocs = new ArrayList<>();
        MultiValueMap<String, Object> multipartBody = new LinkedMultiValueMap<>();

        for (MultipartFile file : files) {
            if (file.isEmpty()) {
                throw new RuntimeException("File '" + file.getOriginalFilename() + "' is empty.");
            }
            if (file.getSize() > MAX_FILE_SIZE) {
                throw new RuntimeException("File '" + file.getOriginalFilename() + "' exceeds 25 MB limit.");
            }
            String originalName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
            String lower = originalName.toLowerCase();
            String ext = lower.contains(".") ? lower.substring(lower.lastIndexOf('.')) : "";
            if (!ALLOWED_EXTENSIONS.contains(ext)) {
                throw new RuntimeException("Unsupported file format for '" + originalName + "'. Allowed: PDF, XLSX, XLS, CSV, DOCX, PNG, JPG, JPEG.");
            }

            byte[] bytes = file.getBytes();
            String hash = sha256(bytes);

            // Prevent duplicate processing of already-approved documents
            Optional<FinancialDocument> dup = documentRepository.findByStartupIdAndFileHash(startupId, hash);
            if (dup.isPresent() && "APPROVED".equalsIgnoreCase(dup.get().getStatus())) {
                throw new RuntimeException("Duplicate document detected: '" + originalName + "' was already processed and approved.");
            }

            String storedName = System.currentTimeMillis() + "_" + originalName.replaceAll("[^a-zA-Z0-9._-]", "_");
            Path targetPath = storageDir.resolve(storedName);
            Files.write(targetPath, bytes);

            FinancialDocument doc = new FinancialDocument();
            doc.setStartup(startup);
            doc.setFileName(originalName);
            doc.setFileType(file.getContentType());
            doc.setFileSize(file.getSize());
            doc.setFilePath(targetPath.toString());
            doc.setFileHash(hash);
            doc.setStatus("EXTRACTING");
            doc.setUploadedAt(LocalDateTime.now());
            savedDocs.add(documentRepository.save(doc));

            ByteArrayResource resource = new ByteArrayResource(bytes) {
                @Override
                public String getFilename() {
                    return originalName;
                }
            };
            multipartBody.add("files", resource);
        }

        // Call Python FastAPI extraction engine
        Map<String, Object> mlResp;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.MULTIPART_FORM_DATA);
            HttpEntity<MultiValueMap<String, Object>> reqEntity = new HttpEntity<>(multipartBody, headers);
            ResponseEntity<Map> resp = restTemplate.postForEntity(ML_EXTRACT_URL, reqEntity, Map.class);
            mlResp = resp.getBody();
            if (mlResp == null) {
                throw new RuntimeException("Empty response from extraction service.");
            }
        } catch (Exception e) {
            for (FinancialDocument doc : savedDocs) {
                doc.setStatus("FAILED");
                doc.setErrorMessage("Extraction service unreachable: " + e.getMessage());
                documentRepository.save(doc);
            }
            throw new RuntimeException("Financial extraction service failed (ensure Python ml_service is running on port 8000): " + e.getMessage());
        }

        // Update FinancialDocument metadata from ML results
        List<Map<String, Object>> docMetaList = (List<Map<String, Object>>) mlResp.getOrDefault("documents", List.of());
        Map<String, FinancialDocument> docByName = new HashMap<>();
        for (int i = 0; i < savedDocs.size(); i++) {
            FinancialDocument doc = savedDocs.get(i);
            docByName.put(doc.getFileName(), doc);
            if (i < docMetaList.size()) {
                Map<String, Object> meta = docMetaList.get(i);
                doc.setStatementType(String.valueOf(meta.getOrDefault("statementType", "OTHER_FINANCIAL_DOCUMENT")));
                doc.setReportingPeriod(String.valueOf(meta.getOrDefault("reportingPeriod", "")));
                doc.setCurrency(String.valueOf(meta.getOrDefault("currency", "INR")));
                String st = String.valueOf(meta.getOrDefault("status", "EXTRACTED"));
                doc.setStatus("FAILED".equals(st) ? "FAILED" : "VERIFICATION_REQUIRED");
                if (meta.get("error") != null) {
                    doc.setErrorMessage(String.valueOf(meta.get("error")));
                }
                documentRepository.save(doc);
            }
        }

        // Create DocumentExtraction batch (Verification Required - never auto-approved!)
        DocumentExtraction extraction = new DocumentExtraction();
        extraction.setStartup(startup);
        extraction.setStatus("VERIFICATION_REQUIRED");
        extraction.setTargetRecordMonth(YearMonth.now().toString());
        try {
            extraction.setConflictsJson(objectMapper.writeValueAsString(mlResp.getOrDefault("conflicts", List.of())));
            extraction.setMissingFieldsJson(objectMapper.writeValueAsString(mlResp.getOrDefault("missingFields", List.of())));
            extraction.setWarningsJson(objectMapper.writeValueAsString(mlResp.getOrDefault("warnings", List.of())));
        } catch (Exception ignored) {}
        extraction.setCreatedAt(LocalDateTime.now());
        DocumentExtraction savedExtraction = extractionRepository.save(extraction);

        // Save ExtractedFinancialData rows
        List<Map<String, Object>> extractedFields = (List<Map<String, Object>>) mlResp.getOrDefault("extractedFields", List.of());
        for (Map<String, Object> f : extractedFields) {
            ExtractedFinancialData row = new ExtractedFinancialData();
            row.setExtraction(savedExtraction);
            String srcName = String.valueOf(f.getOrDefault("sourceDocument", ""));
            row.setFinancialDocument(docByName.get(srcName));
            row.setMetricKey(String.valueOf(f.get("metricKey")));
            row.setMetricLabel(String.valueOf(f.getOrDefault("metricLabel", f.get("metricKey"))));
            row.setCategory(String.valueOf(f.getOrDefault("category", "General")));
            Double val = f.get("value") instanceof Number ? ((Number) f.get("value")).doubleValue() : null;
            row.setExtractedValue(val);
            row.setEditedValue(val);
            row.setOriginalValue(String.valueOf(f.getOrDefault("originalValue", "")));
            row.setSourceDocumentName(srcName);
            row.setStatementType(String.valueOf(f.getOrDefault("statementType", "")));
            row.setReportingPeriod(String.valueOf(f.getOrDefault("reportingPeriod", "")));
            row.setGranularity(String.valueOf(f.getOrDefault("granularity", "MONTHLY")));
            row.setConfidence(f.get("confidence") instanceof Number ? ((Number) f.get("confidence")).doubleValue() : 0.8);
            row.setApprovalStatus("PENDING");
            extractedDataRepository.save(row);
        }

        return getExtractionDetails(savedExtraction.getId(), authEmail);
    }

    @Override
    public List<Map<String, Object>> getDocuments(Long startupId, String authEmail) {
        verifyAccess(startupId, authEmail);
        return documentRepository.findByStartupIdOrderByUploadedAtDesc(startupId).stream().map(d -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", d.getId());
            m.put("fileName", d.getFileName());
            m.put("fileSize", d.getFileSize());
            m.put("statementType", d.getStatementType());
            m.put("reportingPeriod", d.getReportingPeriod());
            m.put("currency", d.getCurrency());
            m.put("status", d.getStatus());
            m.put("errorMessage", d.getErrorMessage());
            m.put("uploadedAt", d.getUploadedAt());
            return m;
        }).collect(Collectors.toList());
    }

    @Override
    public List<Map<String, Object>> getExtractions(Long startupId, String authEmail) {
        verifyAccess(startupId, authEmail);
        return extractionRepository.findByStartupIdOrderByCreatedAtDesc(startupId).stream().map(e -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.getId());
            m.put("status", e.getStatus());
            m.put("targetRecordMonth", e.getTargetRecordMonth());
            m.put("createdAt", e.getCreatedAt());
            m.put("fieldCount", extractedDataRepository.findByExtractionIdOrderByIdAsc(e.getId()).size());
            return m;
        }).collect(Collectors.toList());
    }

    @Override
    public Map<String, Object> getExtractionDetails(Long extractionId, String authEmail) {
        DocumentExtraction extraction = extractionRepository.findById(extractionId)
                .orElseThrow(() -> new RuntimeException("Extraction not found"));
        verifyAccess(extraction.getStartup().getId(), authEmail);

        List<ExtractedFinancialData> fields = extractedDataRepository.findByExtractionIdOrderByIdAsc(extractionId);
        List<Map<String, Object>> fieldMaps = fields.stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId());
            m.put("metricKey", f.getMetricKey());
            m.put("metricLabel", f.getMetricLabel());
            m.put("category", f.getCategory());
            m.put("extractedValue", f.getExtractedValue());
            m.put("editedValue", f.getEditedValue());
            m.put("originalValue", f.getOriginalValue());
            m.put("sourceDocumentName", f.getSourceDocumentName());
            m.put("statementType", f.getStatementType());
            m.put("reportingPeriod", f.getReportingPeriod());
            m.put("granularity", f.getGranularity());
            m.put("confidence", f.getConfidence());
            m.put("approvalStatus", f.getApprovalStatus());
            return m;
        }).collect(Collectors.toList());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("extractionId", extraction.getId());
        res.put("startupId", extraction.getStartup().getId());
        res.put("status", extraction.getStatus());
        res.put("targetRecordMonth", extraction.getTargetRecordMonth());
        res.put("createdAt", extraction.getCreatedAt());
        res.put("fields", fieldMaps);
        try {
            res.put("conflicts", objectMapper.readValue(extraction.getConflictsJson() != null ? extraction.getConflictsJson() : "[]", new TypeReference<List<Object>>() {}));
            res.put("missingFields", objectMapper.readValue(extraction.getMissingFieldsJson() != null ? extraction.getMissingFieldsJson() : "[]", new TypeReference<List<Object>>() {}));
            res.put("warnings", objectMapper.readValue(extraction.getWarningsJson() != null ? extraction.getWarningsJson() : "[]", new TypeReference<List<String>>() {}));
        } catch (Exception ignored) {
            res.put("conflicts", List.of());
            res.put("missingFields", List.of());
            res.put("warnings", List.of());
        }
        return res;
    }

    @Override
    @Transactional
    public Map<String, Object> approveAndSave(Long extractionId, ExtractionApprovalRequestDTO request, String authEmail) {
        DocumentExtraction extraction = extractionRepository.findById(extractionId)
                .orElseThrow(() -> new RuntimeException("Extraction not found"));
        Startup startup = verifyAccess(extraction.getStartup().getId(), authEmail);
        User user = getAuthUser(authEmail);

        if ("APPROVED".equalsIgnoreCase(extraction.getStatus())) {
            throw new RuntimeException("This extraction has already been approved and saved.");
        }

        String targetMonth = (request.getTargetRecordMonth() != null && request.getTargetRecordMonth().matches("^\\d{4}-\\d{2}$"))
                ? request.getTargetRecordMonth()
                : extraction.getTargetRecordMonth();

        Optional<StartupFinancialRecord> existingOpt = financialRecordRepository
                .findByStartupIdAndRecordMonth(startup.getId(), targetMonth);

        if (existingOpt.isPresent() && !request.isOverwriteExistingMonth()) {
            throw new RuntimeException("A financial record for period " + targetMonth + " already exists. Choose a different reporting month or enable overwrite confirmation.");
        }

        List<ExtractedFinancialData> dbFields = extractedDataRepository.findByExtractionIdOrderByIdAsc(extractionId);
        Map<Long, ExtractedFinancialData> fieldById = dbFields.stream()
                .collect(Collectors.toMap(ExtractedFinancialData::getId, f -> f));

        int approvedCnt = 0;
        int rejectedCnt = 0;
        Map<String, Double> approvedValues = new HashMap<>();
        Set<FinancialDocument> touchedDocs = new HashSet<>();

        if (request.getFields() != null) {
            for (ExtractionApprovalRequestDTO.ApprovedFieldDTO fDto : request.getFields()) {
                ExtractedFinancialData entity = fieldById.get(fDto.getId());
                if (entity == null) continue;
                String status = "REJECTED".equalsIgnoreCase(fDto.getApprovalStatus()) ? "REJECTED" : "APPROVED";
                entity.setApprovalStatus(status);
                if (fDto.getValue() != null) {
                    entity.setEditedValue(fDto.getValue());
                }
                extractedDataRepository.save(entity);

                if ("APPROVED".equals(status) && entity.getEditedValue() != null) {
                    approvedValues.put(entity.getMetricKey(), entity.getEditedValue());
                    approvedCnt++;
                } else {
                    rejectedCnt++;
                }
                if (entity.getFinancialDocument() != null) {
                    touchedDocs.add(entity.getFinancialDocument());
                }
            }
        }

        if (approvedCnt == 0) {
            throw new RuntimeException("At least one extracted financial field must be approved before saving.");
        }

        // Persist into StartupFinancialRecord for Financial Health & Bankruptcy Risk Prediction
        StartupFinancialRecord rec = existingOpt.orElseGet(() -> {
            StartupFinancialRecord r = new StartupFinancialRecord();
            r.setStartup(startup);
            r.setRecordMonth(targetMonth);
            r.setCreatedAt(LocalDateTime.now());
            return r;
        });

        double mRev = approvedValues.getOrDefault("monthlyRevenue", rec.getMonthlyRevenue() != null ? rec.getMonthlyRevenue() : 0.0);
        double aRev = approvedValues.getOrDefault("annualRevenue", mRev > 0 ? mRev * 12.0 : (rec.getAnnualRevenue() != null ? rec.getAnnualRevenue() : 0.0));
        double opex = approvedValues.getOrDefault("operatingExpenses", rec.getMonthlyOperatingExpenses() != null ? rec.getMonthlyOperatingExpenses() : 0.0);
        double cogs = approvedValues.getOrDefault("cogs", rec.getCogs() != null ? rec.getCogs() : 0.0);
        double otherOpex = approvedValues.getOrDefault("otherExpenses", Math.max(0.0, opex - cogs));
        double cash = approvedValues.getOrDefault("cashBalance", rec.getCurrentCashBalance() != null ? rec.getCurrentCashBalance() : 0.0);
        double inflow = approvedValues.getOrDefault("cashInflow", mRev);
        double outflow = approvedValues.getOrDefault("cashOutflow", opex);
        double burn = approvedValues.getOrDefault("monthlyBurnRate", Math.max(0.0, outflow - inflow));
        double debt = approvedValues.getOrDefault("outstandingDebt", rec.getTotalOutstandingDebt() != null ? rec.getTotalOutstandingDebt() : 0.0);
        double stLiab = approvedValues.getOrDefault("currentLiabilities", rec.getShortTermLiabilities() != null ? rec.getShortTermLiabilities() : 0.0);
        double ltLiab = approvedValues.getOrDefault("longTermLiabilities", rec.getLongTermLiabilities() != null ? rec.getLongTermLiabilities() : 0.0);
        double ap = approvedValues.getOrDefault("accountsPayable", rec.getAccountsPayable() != null ? rec.getAccountsPayable() : 0.0);
        double ar = approvedValues.getOrDefault("accountsReceivable", rec.getAccountsReceivable() != null ? rec.getAccountsReceivable() : 0.0);
        double currAssets = approvedValues.getOrDefault("currentAssets", cash + ar);
        double totAssets = approvedValues.getOrDefault("totalAssets", currAssets);

        double gm = approvedValues.containsKey("grossProfitMargin")
                ? approvedValues.get("grossProfitMargin")
                : (mRev > 0 ? Math.round(((mRev - cogs) / mRev) * 10000.0) / 100.0 : 0.0);
        double nm = approvedValues.containsKey("netProfitMargin")
                ? approvedValues.get("netProfitMargin")
                : (mRev > 0 ? Math.round(((mRev - opex) / mRev) * 10000.0) / 100.0 : 0.0);
        Double ebitda = approvedValues.get("ebitda");

        rec.setMonthlyRevenue(mRev);
        rec.setAnnualRevenue(aRev);
        rec.setMonthlyOperatingExpenses(opex);
        rec.setCogs(cogs);
        rec.setOtherOperatingExpenses(otherOpex);
        rec.setCurrentCashBalance(cash);
        rec.setMonthlyCashBurnRate(burn);
        rec.setMonthlyCashInflow(inflow);
        rec.setMonthlyCashOutflow(outflow);
        rec.setTotalOutstandingDebt(debt);
        rec.setShortTermLiabilities(stLiab);
        rec.setLongTermLiabilities(ltLiab);
        rec.setAccountsPayable(ap);
        rec.setAccountsReceivable(ar);
        rec.setCurrentAssets(currAssets);
        rec.setTotalAssets(totAssets);
        rec.setGrossProfitMargin(gm);
        rec.setNetProfitMargin(nm);
        if (ebitda != null) rec.setEbitda(ebitda);
        rec.setNotes("Populated via AI Financial Document Extraction (#" + extractionId + ")");
        rec.setUpdatedAt(LocalDateTime.now());
        StartupFinancialRecord savedRec = financialRecordRepository.save(rec);

        // Save audit trail: FinancialDataSource & FinancialDataApproval & update doc statuses
        for (FinancialDocument doc : touchedDocs) {
            doc.setStatus("APPROVED");
            documentRepository.save(doc);

            FinancialDataSource src = new FinancialDataSource();
            src.setStartup(startup);
            src.setFinancialRecordId(savedRec.getId());
            src.setSourceDocumentName(doc.getFileName());
            src.setStatementType(doc.getStatementType());
            src.setReportingPeriod(targetMonth);
            src.setLinkedAt(LocalDateTime.now());
            dataSourceRepository.save(src);
        }

        FinancialDataApproval approval = new FinancialDataApproval();
        approval.setExtraction(extraction);
        approval.setStartup(startup);
        approval.setApprovedBy(user);
        approval.setApprovedCount(approvedCnt);
        approval.setRejectedCount(rejectedCnt);
        approval.setTargetRecordMonth(targetMonth);
        approval.setApprovedAt(LocalDateTime.now());
        approvalRepository.save(approval);

        extraction.setStatus("APPROVED");
        extraction.setTargetRecordMonth(targetMonth);
        extractionRepository.save(extraction);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("status", "APPROVED");
        out.put("financialRecordId", savedRec.getId());
        out.put("targetRecordMonth", targetMonth);
        out.put("approvedCount", approvedCnt);
        out.put("rejectedCount", rejectedCnt);
        return out;
    }

    @Override
    @Transactional
    public Map<String, Object> cancelExtraction(Long extractionId, String authEmail) {
        DocumentExtraction extraction = extractionRepository.findById(extractionId)
                .orElseThrow(() -> new RuntimeException("Extraction not found"));
        verifyAccess(extraction.getStartup().getId(), authEmail);

        extraction.setStatus("CANCELLED");
        extractionRepository.save(extraction);

        List<ExtractedFinancialData> fields = extractedDataRepository.findByExtractionIdOrderByIdAsc(extractionId);
        for (ExtractedFinancialData f : fields) {
            f.setApprovalStatus("REJECTED");
            extractedDataRepository.save(f);
            if (f.getFinancialDocument() != null && "VERIFICATION_REQUIRED".equals(f.getFinancialDocument().getStatus())) {
                f.getFinancialDocument().setStatus("CANCELLED");
                documentRepository.save(f.getFinancialDocument());
            }
        }
        return Map.of("status", "CANCELLED", "extractionId", extractionId);
    }
}
