package com.example.demo.Service;

import com.example.demo.DTO.ExtractionApprovalRequestDTO;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;

public interface FinancialDocumentExtractionService {

    Map<String, Object> uploadAndExtract(Long startupId, List<MultipartFile> files, String authEmail) throws IOException;

    List<Map<String, Object>> getDocuments(Long startupId, String authEmail);

    List<Map<String, Object>> getExtractions(Long startupId, String authEmail);

    Map<String, Object> getExtractionDetails(Long extractionId, String authEmail);

    Map<String, Object> approveAndSave(Long extractionId, ExtractionApprovalRequestDTO request, String authEmail);

    Map<String, Object> cancelExtraction(Long extractionId, String authEmail);
}
