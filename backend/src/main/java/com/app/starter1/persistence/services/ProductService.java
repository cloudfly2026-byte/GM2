package com.app.starter1.persistence.services;

import com.app.starter1.persistence.entity.Contrato;
import com.app.starter1.persistence.entity.Customer;
import com.app.starter1.persistence.entity.Image;
import com.app.starter1.persistence.entity.Product;
import com.app.starter1.persistence.exeptions.ProductNotFoundException;
import com.app.starter1.persistence.repository.ContratoRepository;
import com.app.starter1.persistence.repository.CustomerRepository;
import com.app.starter1.persistence.repository.ImageRepository;
import com.app.starter1.persistence.repository.ProductRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.lang.Contract;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class ProductService {

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private ContratoRepository contratoRepository;

    // Inyectar el repositorio de imágenes
    @Autowired
    private ImageRepository imageRepository;

    /**
     * Obtiene los productos asociados a un cliente dado.
     *
     * @param customerId ID del cliente
     * @return Lista de productos asociados al cliente
     */
    public List<Product> getProductsByCustomer(Long customerId) {
        return productRepository.findByCustomer(customerId);
    }

    /**
     * Guarda un producto y actualiza su relación con el contrato asociado al cliente.
     *
     * @param producto Producto a guardar
     * @param clienteId ID del cliente asociado al producto
     * @return Producto guardado
     */
    @Transactional
    public Product guardarProductoConContrato(Product producto, Long customerId) {
        // Obtener el contrato asociado al cliente o crearlo automáticamente si aún no existe
        Contrato contrato = contratoRepository.findByClienteId(customerId).orElseGet(() -> {
            Customer customer = customerRepository.findById(customerId)
                    .orElseThrow(() -> new RuntimeException("Cliente no encontrado con ID: " + customerId));
            Contrato nuevoContrato = new Contrato();
            nuevoContrato.setFechaInicio(LocalDate.now());
            nuevoContrato.setFechaFinal(LocalDate.now().plusYears(1));
            nuevoContrato.setDescripcionContrato("");
            nuevoContrato.setEstado("1");
            nuevoContrato.setCliente(customer);
            nuevoContrato.setProductos(new HashSet<>());
            return contratoRepository.save(nuevoContrato);
        });

        // Guardar el producto
        Product productoGuardado = productRepository.save(producto);

        // Agregar el producto a la lista de productos del contrato
        if (contrato.getProductos() == null) {
            contrato.setProductos(new HashSet<>());
        }
        contrato.getProductos().add(productoGuardado);
        contratoRepository.save(contrato); // Guardar el contrato con el producto asociado

        return productoGuardado;
    }


    /**
     * Actualiza los datos de un producto existente.
     *
     * @param productId ID del producto a actualizar
     * @param updatedProduct Datos actualizados del producto
     * @return Producto actualizado
     */
    public Product actualizarProducto(Long productId, Product updatedProduct) {
        Product existingProduct = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Producto con ID " + productId + " no encontrado"));

        if (updatedProduct.getProductType() != null) existingProduct.setProductType(updatedProduct.getProductType());
        if (updatedProduct.getProductCode() != null) existingProduct.setProductCode(updatedProduct.getProductCode());
        if (updatedProduct.getProductName() != null) existingProduct.setProductName(updatedProduct.getProductName());
        if (updatedProduct.getBrand() != null) existingProduct.setBrand(updatedProduct.getBrand());
        if (updatedProduct.getModel() != null) existingProduct.setModel(updatedProduct.getModel());
        if (updatedProduct.getLicensePlate() != null) existingProduct.setLicensePlate(updatedProduct.getLicensePlate());
        if (updatedProduct.getProductClass() != null) existingProduct.setProductClass(updatedProduct.getProductClass());
        if (updatedProduct.getClassification() != null) existingProduct.setClassification(updatedProduct.getClassification());
        if (updatedProduct.getStatus() != null) existingProduct.setStatus(updatedProduct.getStatus());
        if (updatedProduct.getDateAdded() != null) existingProduct.setDateAdded(updatedProduct.getDateAdded());
        if (updatedProduct.getInvimaRegister() != null) existingProduct.setInvimaRegister(updatedProduct.getInvimaRegister());
        if (updatedProduct.getOrigin() != null) existingProduct.setOrigin(updatedProduct.getOrigin());
        if (updatedProduct.getVoltage() != null) existingProduct.setVoltage(updatedProduct.getVoltage());
        if (updatedProduct.getPower() != null) existingProduct.setPower(updatedProduct.getPower());
        if (updatedProduct.getFrequency() != null) existingProduct.setFrequency(updatedProduct.getFrequency());
        if (updatedProduct.getAmperage() != null) existingProduct.setAmperage(updatedProduct.getAmperage());
        if (updatedProduct.getPurchaseDate() != null) existingProduct.setPurchaseDate(updatedProduct.getPurchaseDate());
        if (updatedProduct.getBookValue() != null) existingProduct.setBookValue(updatedProduct.getBookValue());
        if (updatedProduct.getSupplier() != null) existingProduct.setSupplier(updatedProduct.getSupplier());
        if (updatedProduct.getWarranty() != null) existingProduct.setWarranty(updatedProduct.getWarranty());
        if (updatedProduct.getWarrantyStartDate() != null) existingProduct.setWarrantyStartDate(updatedProduct.getWarrantyStartDate());
        if (updatedProduct.getWarrantyEndDate() != null) existingProduct.setWarrantyEndDate(updatedProduct.getWarrantyEndDate());
        if (updatedProduct.getManual() != null) existingProduct.setManual(updatedProduct.getManual());
        if (updatedProduct.getDatosMetrologicos() != null) existingProduct.setDatosMetrologicos(updatedProduct.getDatosMetrologicos());
        if (updatedProduct.getPeriodicity() != null) existingProduct.setPeriodicity(updatedProduct.getPeriodicity());
        if (updatedProduct.getLocation() != null) existingProduct.setLocation(updatedProduct.getLocation());
        if (updatedProduct.getPlacement() != null) existingProduct.setPlacement(updatedProduct.getPlacement());
        if (updatedProduct.getVerification() != null) existingProduct.setVerification(updatedProduct.getVerification());
        if (updatedProduct.getImage() != null) existingProduct.setImage(updatedProduct.getImage());

        return productRepository.save(existingProduct);
    }

    /**
     * Actualiza un producto desde el importador aplicando tanto valores nuevos como limpieza de celdas vacías
     * únicamente para las columnas que fueron incluidas/mapeadas en el archivo importado.
     */
    public Product actualizarProductoImportado(Long productId, Product incoming, java.util.Set<String> mappedFields) {
        if (mappedFields == null || mappedFields.isEmpty()) {
            return actualizarProducto(productId, incoming);
        }
        Product existingProduct = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Producto con ID " + productId + " no encontrado"));

        // Los 4 obligatorios del importador nunca se vacían
        if (incoming.getProductName() != null) existingProduct.setProductName(incoming.getProductName());
        if (incoming.getBrand() != null) existingProduct.setBrand(incoming.getBrand());
        if (incoming.getModel() != null) existingProduct.setModel(incoming.getModel());
        if (incoming.getProductCode() != null) existingProduct.setProductCode(incoming.getProductCode());

        if (mappedFields.contains("typeDevice") || incoming.getProductType() != null) existingProduct.setProductType(incoming.getProductType());
        if (mappedFields.contains("licensePlate") || incoming.getLicensePlate() != null) existingProduct.setLicensePlate(incoming.getLicensePlate());
        if (mappedFields.contains("productClass") || incoming.getProductClass() != null) existingProduct.setProductClass(incoming.getProductClass());
        if (mappedFields.contains("classification") || incoming.getClassification() != null) existingProduct.setClassification(incoming.getClassification());
        if (mappedFields.contains("status") || incoming.getStatus() != null) existingProduct.setStatus(incoming.getStatus());
        if (mappedFields.contains("invimaRegister") || incoming.getInvimaRegister() != null) existingProduct.setInvimaRegister(incoming.getInvimaRegister());
        if (mappedFields.contains("origin") || incoming.getOrigin() != null) existingProduct.setOrigin(incoming.getOrigin());
        if (mappedFields.contains("voltage") || incoming.getVoltage() != null) existingProduct.setVoltage(incoming.getVoltage());
        if (mappedFields.contains("power") || incoming.getPower() != null) existingProduct.setPower(incoming.getPower());
        if (mappedFields.contains("frequency") || incoming.getFrequency() != null) existingProduct.setFrequency(incoming.getFrequency());
        if (mappedFields.contains("amperage") || incoming.getAmperage() != null) existingProduct.setAmperage(incoming.getAmperage());
        if (mappedFields.contains("purchaseDate") || incoming.getPurchaseDate() != null) existingProduct.setPurchaseDate(incoming.getPurchaseDate());
        if (mappedFields.contains("bookValue") || incoming.getBookValue() != null) existingProduct.setBookValue(incoming.getBookValue());
        if (mappedFields.contains("supplier") || incoming.getSupplier() != null) existingProduct.setSupplier(incoming.getSupplier());
        if (mappedFields.contains("warranty") || incoming.getWarranty() != null) existingProduct.setWarranty(incoming.getWarranty());
        if (mappedFields.contains("warrantyStartDate") || incoming.getWarrantyStartDate() != null) existingProduct.setWarrantyStartDate(incoming.getWarrantyStartDate());
        if (mappedFields.contains("warrantyEndDate") || incoming.getWarrantyEndDate() != null) existingProduct.setWarrantyEndDate(incoming.getWarrantyEndDate());
        if (mappedFields.contains("manual") || incoming.getManual() != null) existingProduct.setManual(incoming.getManual());
        if (mappedFields.contains("datosMetrologicos") || incoming.getDatosMetrologicos() != null) existingProduct.setDatosMetrologicos(incoming.getDatosMetrologicos());
        if (mappedFields.contains("periodicity") || incoming.getPeriodicity() != null) existingProduct.setPeriodicity(incoming.getPeriodicity());
        if (mappedFields.contains("location") || incoming.getLocation() != null) existingProduct.setLocation(incoming.getLocation());
        if (mappedFields.contains("placement") || incoming.getPlacement() != null) existingProduct.setPlacement(incoming.getPlacement());

        return productRepository.save(existingProduct);
    }


    private void eliminarImagen(Image imagen) {
        try {
            // Eliminar la imagen del sistema de archivos
            Path filePath = Paths.get("uploads/images/" + imagen.getName());
            Files.deleteIfExists(filePath);

            // Eliminar la imagen de la base de datos
            imageRepository.delete(imagen);
        } catch (Exception e) {
            throw new RuntimeException("Error al eliminar la imagen: " + e.getMessage(), e);
        }
    }


}
