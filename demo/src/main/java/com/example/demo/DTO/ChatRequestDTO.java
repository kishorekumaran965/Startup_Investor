package com.example.demo.DTO;

import lombok.Data;
import java.util.List;

@Data
public class ChatRequestDTO {
    private Long startupId;
    private Long conversationId; // null = new conversation
    private String question;
    private List<String> documentIds; // Optional: filter to specific doc IDs (e.g. "vault_12")
}
