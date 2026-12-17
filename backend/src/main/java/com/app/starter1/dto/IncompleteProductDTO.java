package com.app.starter1.dto;

import com.app.starter1.persistence.entity.Image;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IncompleteProductDTO {

    private Long id;
    private Long productType;
    private String productCode;
    private String productName;
    private String brand;
    private String model;
    private String licensePlate;
    private String productClass;
    private String classification;
    private String status;
    private LocalDate dateAdded;
    private String invimaRegister;
    private String origin;
    private String voltage;
    private String power;
    private String frequency;
    private String amperage;
    private String datosMetrologicos;
    private LocalDate purchaseDate;
    private Long bookValue;
    private String supplier;
    private Long customer;
    private String customerName;
    private String warranty;
    private LocalDate warrantyStartDate;
    private LocalDate warrantyEndDate;
    private String manual;
    private String periodicity;
    private String location;
    private String placement;
    private Boolean verification;
    private Image image;

    private List<String> missingFields;
    private int missingCount;
    private int totalRequired;
}
