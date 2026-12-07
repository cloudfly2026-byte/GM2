package com.app.starter1.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.LinkedHashMap;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductImportRowResult {
    private Integer rowNumber;
    private String status; // VALID, ERROR, EXCLUDED, CREATED, FAILED
    private Long productId;
    @Builder.Default
    private Map<String, String> errors = new LinkedHashMap<>();
    @Builder.Default
    private Map<String, Object> normalizedValues = new LinkedHashMap<>();
}
