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
public class FileSystemStorageService  implements StorageService{

    @Value("${media.location}")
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

    @Override
    public String Store(MultipartFile file, Long productId) {
        try {
            if (file == null || file.isEmpty()) {
                throw new IllegalArgumentException("No existe archivo");
            }

            String originalFilename = file.getOriginalFilename();
            if (originalFilename == null || originalFilename.isBlank()) {
                throw new IllegalArgumentException("El archivo no tiene un nombre válido.");
            }
            String cleanName = Paths.get(originalFilename).getFileName().toString().replaceAll("\\s+", "_");
            String finalFilename = (productId != null && productId > 0)
                    ? productId + "_" + cleanName
                    : cleanName;

            Path baseDir = rootLocation.normalize().toAbsolutePath();
            Path destinationFile = baseDir.resolve(finalFilename).normalize().toAbsolutePath();
            if (!destinationFile.startsWith(baseDir)) {
                throw new IllegalArgumentException("Ruta de archivo no permitida.");
            }

            try (InputStream inputStream = file.getInputStream()) {
                Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
            }

            return finalFilename;
        } catch (IOException e) {
            throw new RuntimeException("Error al cargar fichero", e);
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
        try {
            Path fileToDelete = rootLocation.resolve(filename).normalize().toAbsolutePath();
                System.out.println(fileToDelete);

            if (Files.exists(fileToDelete)) {
                Files.delete(fileToDelete);
            } else {
                System.out.println("no existe archivo");

            }
        } catch (IOException e) {
            throw new RuntimeException("Error al intentar eliminar el archivo: " + filename, e);
        }
    }


}
