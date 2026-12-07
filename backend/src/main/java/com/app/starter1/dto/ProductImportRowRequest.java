package com.app.starter1.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductImportRowRequest {
    private Integer rowNumber;
    private boolean excluded;

    private String productName;
    private String brand;
    private String model;
    private String productCode;
    private String licensePlate;
    private String location;
    private String placement;
    private String invimaRegister;
    private String origin;
    private String typeDevice;
    private String productClass;
    private String classification;
    private String status;
    private String voltage;
    private String power;
    private String frequency;
    private String amperage;
    private String purchaseDate;
    private String bookValue;
    private String supplier;
    private String warranty;
    private String warrantyStartDate;
    private String warrantyEndDate;
    private String manual;
    private String periodicity;
    private String datosMetrologicos;
    private String customer;
}
