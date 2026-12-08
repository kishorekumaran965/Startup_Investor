package com.example.demo.DTO;

import lombok.Data;
import java.util.List;

@Data
public class ExtractionApprovalRequestDTO {
    private String targetRecordMonth; // YYYY-MM (optional, defaults to current or detected)
    private boolean overwriteExistingMonth = false;
    private List<ApprovedFieldDTO> fields;

    @Data
    public static class ApprovedFieldDTO {
        private Long id;
        private String metricKey;
        private Double value;
        private String approvalStatus; // APPROVED or REJECTED
    }
}
