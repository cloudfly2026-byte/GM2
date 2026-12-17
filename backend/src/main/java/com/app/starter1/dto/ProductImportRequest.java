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
public class ProductImportRequest {
    private String idempotencyKey;
    private Long defaultCustomerId;
    @Builder.Default
    private List<String> mappedFields = new ArrayList<>();
    @Builder.Default
    private List<ProductImportRowRequest> rows = new ArrayList<>();
}
