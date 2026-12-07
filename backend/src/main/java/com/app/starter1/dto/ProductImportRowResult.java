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
    private String status; // VALID, UPDATE, UNCHANGED, ERROR, EXCLUDED, CREATED, UPDATED, FAILED
    private String action; // CREATE, UPDATE, SKIP
    private Long productId;
    private Long matchedProductId;
    @Builder.Default
    private Map<String, String> errors = new LinkedHashMap<>();
    @Builder.Default
    private Map<String, Object> normalizedValues = new LinkedHashMap<>();
    @Builder.Default
    private Map<String, Map<String, String>> changes = new LinkedHashMap<>();
}
