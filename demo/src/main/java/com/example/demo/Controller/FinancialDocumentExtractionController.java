package com.example.demo.Controller;

import com.example.demo.DTO.ExtractionApprovalRequestDTO;
import com.example.demo.Service.FinancialDocumentExtractionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/financial-documents")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class FinancialDocumentExtractionController {

    private final FinancialDocumentExtractionService extractionService;

    @PostMapping(value = "/upload/{startupId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> uploadAndExtract(
            @PathVariable Long startupId,
            @RequestParam("files") List<MultipartFile> files,
            Authentication auth) throws IOException {
        return ResponseEntity.ok(extractionService.uploadAndExtract(startupId, files, auth.getName()));
    }

    @GetMapping("/{startupId}")
    public ResponseEntity<List<Map<String, Object>>> getDocuments(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(extractionService.getDocuments(startupId, auth.getName()));
    }

    @GetMapping("/extractions/{startupId}")
    public ResponseEntity<List<Map<String, Object>>> getExtractions(
            @PathVariable Long startupId,
            Authentication auth) {
        return ResponseEntity.ok(extractionService.getExtractions(startupId, auth.getName()));
    }

    @GetMapping("/extraction/{extractionId}")
    public ResponseEntity<Map<String, Object>> getExtractionDetails(
            @PathVariable Long extractionId,
            Authentication auth) {
        return ResponseEntity.ok(extractionService.getExtractionDetails(extractionId, auth.getName()));
    }

    @PostMapping("/extraction/{extractionId}/approve")
    public ResponseEntity<Map<String, Object>> approveAndSave(
            @PathVariable Long extractionId,
            @RequestBody ExtractionApprovalRequestDTO request,
            Authentication auth) {
        return ResponseEntity.ok(extractionService.approveAndSave(extractionId, request, auth.getName()));
    }

    @PostMapping("/extraction/{extractionId}/cancel")
    public ResponseEntity<Map<String, Object>> cancelExtraction(
            @PathVariable Long extractionId,
            Authentication auth) {
        return ResponseEntity.ok(extractionService.cancelExtraction(extractionId, auth.getName()));
    }
}
