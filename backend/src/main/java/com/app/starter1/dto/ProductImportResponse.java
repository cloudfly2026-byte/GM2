package com.app.starter1.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductImportResponse {
    private String idempotencyKey;
    private boolean dryRun;
    private boolean replayed;
    private int totalRows;
    private int validCount;
    private int updateCount;
    private int unchangedCount;
    private int errorCount;
    private int excludedCount;
    private int createdCount;
    private int updatedCount;
    private int failedCount;
    @Builder.Default
    private List<ProductImportRowResult> rows = new ArrayList<>();
}
