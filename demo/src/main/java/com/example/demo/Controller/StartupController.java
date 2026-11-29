package com.example.demo.Controller;

import com.example.demo.DTO.StartupRequestDTO;
import com.example.demo.DTO.StartupResponseDTO;
import com.example.demo.DTO.FundingResponseDTO;
import com.example.demo.Service.StartupService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/startups")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class StartupController {

    private final StartupService startupService;
    private final com.example.demo.Service.MlPredictionService mlPredictionService;

    @PostMapping("/{id}/evaluate-ai")
    public java.util.Map<String, Object> evaluateStartupAi(@PathVariable("id") Long id) {
        return mlPredictionService.evaluateStartupPotential(id);
    }

    @PostMapping
    public StartupResponseDTO createStartup(@RequestBody StartupRequestDTO dto) {
        return startupService.saveStartup(dto);
    }

    @PostMapping(value = "/upload-pitch-deck", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    public java.util.Map<String, String> uploadPitchDeck(@RequestParam("file") org.springframework.web.multipart.MultipartFile file) {
        if (file.isEmpty()) {
            throw new RuntimeException("Uploaded file is empty");
        }
        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null) originalFilename = "pitch_deck.pdf";
        String ext = "";
        int dotIdx = originalFilename.lastIndexOf('.');
        if (dotIdx > 0) ext = originalFilename.substring(dotIdx).toLowerCase();
        if (!ext.equals(".pdf") && !ext.equals(".ppt") && !ext.equals(".pptx")) {
            throw new RuntimeException("Only PDF, PPT, and PPTX formats are allowed");
        }

        try {
            java.nio.file.Path dir = java.nio.file.Paths.get("uploads/pitch_decks").toAbsolutePath().normalize();
            java.nio.file.Files.createDirectories(dir);
            String savedName = System.currentTimeMillis() + "_" + originalFilename.replaceAll("\\s+", "_");
            java.nio.file.Path targetPath = dir.resolve(savedName);
            java.nio.file.Files.copy(file.getInputStream(), targetPath, java.nio.file.StandardCopyOption.REPLACE_EXISTING);

            java.util.Map<String, String> resp = new java.util.HashMap<>();
            resp.put("fileName", originalFilename);
            resp.put("fileUrl", "/uploads/pitch_decks/" + savedName);
            return resp;
        } catch (Exception e) {
            throw new RuntimeException("Failed to store pitch deck file: " + e.getMessage(), e);
        }
    }

    @GetMapping
    public List<StartupResponseDTO> getAllStartups() {
        return startupService.getAllStartups();
    }

    @GetMapping("/{id}")
    public StartupResponseDTO getStartupById(@PathVariable("id") Long id) {
        return startupService.getStartupById(id);
    }

    @PutMapping("/{id}")
    public StartupResponseDTO updateStartup(@PathVariable("id") Long id, @RequestBody StartupRequestDTO dto) {
        return startupService.updateStartup(id, dto);
    }

    @DeleteMapping("/{id}")
    public void deleteStartup(@PathVariable("id") Long id) {
        startupService.deleteStartup(id);
    }

    @GetMapping("/{id}/fundings")
    public List<FundingResponseDTO> getStartupFundings(@PathVariable("id") Long id) {
        return startupService.getFundingsByStartupId(id);
    }

    @PutMapping("/{id}/mentor/{mentorId}")
    public StartupResponseDTO assignMentor(@PathVariable("id") Long id, @PathVariable("mentorId") Long mentorId) {
        System.out.println("DEBUG: Controller hitting assignMentor for Startup: " + id + ", Mentor: " + mentorId);
        return startupService.assignMentor(id, mentorId);
    }
}
