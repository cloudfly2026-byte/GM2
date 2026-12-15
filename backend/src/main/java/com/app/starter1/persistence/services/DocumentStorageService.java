package com.app.starter1.persistence.services;


import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

@Service
public class DocumentStorageService implements StorageFileService{

    @Value("${document.location}")
    private String mediaLocation;

    private Path rootLocation;


    @Override
    @PostConstruct
    public void init() throws IOException {
        rootLocation = Paths.get(mediaLocation);
        Files.createDirectories(rootLocation);
    }

    @Override
    public String Store(MultipartFile file) {
        return Store(file, null);
    }

    public String Store(MultipartFile file, Long productId) {
        try {
            if (file == null || file.isEmpty()) {
                throw new IllegalArgumentException("No se ha proporcionado ningún archivo.");
            }

            // Obtener el nombre del archivo y reemplazar espacios en blanco por guiones bajos
            String originalFilename = file.getOriginalFilename();
            if (originalFilename == null || originalFilename.isBlank()) {
                throw new IllegalArgumentException("El archivo no tiene un nombre válido.");
            }
            String cleanName = Paths.get(originalFilename).getFileName().toString();
            String sanitizedFilename = cleanName.replaceAll("\\s+", "_");

            // Anteponer el ID del producto como prefijo para evitar colisiones entre equipos
            String prefix = (productId != null && productId > 0) ? productId + "_" : "";
            String finalFilename = prefix + sanitizedFilename;

            // Construir la ruta de destino validando que permanezca dentro de rootLocation
            Path baseDir = rootLocation.normalize().toAbsolutePath();
            Path destinationFile = baseDir.resolve(finalFilename).normalize().toAbsolutePath();
            if (!destinationFile.startsWith(baseDir)) {
                throw new IllegalArgumentException("Ruta de archivo no permitida.");
            }

            // Si ya existe un archivo con ese nombre, agregar sufijo único para no sobrescribir el anterior
            if (Files.exists(destinationFile)) {
                int dot = sanitizedFilename.lastIndexOf('.');
                String basePart = dot > 0 ? sanitizedFilename.substring(0, dot) : sanitizedFilename;
                String extPart = dot > 0 ? sanitizedFilename.substring(dot) : "";
                finalFilename = prefix + basePart + "_" + System.currentTimeMillis() + extPart;
                destinationFile = baseDir.resolve(finalFilename).normalize().toAbsolutePath();
            }

            // Copiar el archivo al almacenamiento
            try (InputStream inputStream = file.getInputStream()) {
                Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
            }

            return finalFilename;

        } catch (IOException e) {
            throw new RuntimeException("Error al cargar el archivo. Asegúrate de que el archivo sea accesible.", e);
        } catch (IllegalArgumentException e) {
            throw e;  // Relanzar para errores de validación específicos
        }
    }


    @Override
    public Resource LoadAsResource(String filename) {
        if (filename == null || filename.isBlank()) {
            return null;
        }
        try {
            Path baseDir = rootLocation.normalize().toAbsolutePath();
            Path file = baseDir.resolve(filename).normalize().toAbsolutePath();
            if (!file.startsWith(baseDir) || !Files.exists(file) || !Files.isReadable(file)) {
                return null;
            }
            return new UrlResource(file.toUri());
        } catch (MalformedURLException e) {
            return null;
        }
    }


    public void delete(String filename) {
        if (filename == null || filename.isBlank()) {
            return;
        }
        try {
            Path baseDir = rootLocation.normalize().toAbsolutePath();
            Path fileToDelete = baseDir.resolve(filename).normalize().toAbsolutePath();
            if (!fileToDelete.startsWith(baseDir)) {
                return;
            }
            if (Files.exists(fileToDelete)) {
                Files.delete(fileToDelete);
            }
        } catch (IOException e) {
            throw new RuntimeException("Error al intentar eliminar el archivo: " + filename, e);
        }
    }


}
