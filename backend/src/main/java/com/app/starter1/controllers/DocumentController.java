package com.app.starter1.controllers;


import com.app.starter1.dto.DocumentRequest;
import com.app.starter1.persistence.entity.Document;
import com.app.starter1.persistence.repository.DocumentRepository;
import com.app.starter1.persistence.services.DocumentStorageService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/document")
public class DocumentController {

    @Autowired
    DocumentStorageService documentStorageService;

    @Autowired
    DocumentRepository documentRepository;


    @GetMapping("/list/{id}")
    public ResponseEntity<List<Document>> getDocuments(@PathVariable Long id){


        List<Document> documents = documentRepository.findByEquipment(id);

        return ResponseEntity.ok(documents);


    }

    private static final Map<String, String> EXTENSION_CONTENT_TYPES = Map.ofEntries(
            Map.entry(".pdf", "application/pdf"),
            Map.entry(".png", "image/png"),
            Map.entry(".jpg", "image/jpeg"),
            Map.entry(".jpeg", "image/jpeg"),
            Map.entry(".gif", "image/gif"),
            Map.entry(".webp", "image/webp"),
            Map.entry(".svg", "image/svg+xml"),
            Map.entry(".txt", "text/plain; charset=UTF-8"),
            Map.entry(".csv", "text/csv; charset=UTF-8"),
            Map.entry(".doc", "application/msword"),
            Map.entry(".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
            Map.entry(".xls", "application/vnd.ms-excel"),
            Map.entry(".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            Map.entry(".xlsm", "application/vnd.ms-excel.sheet.macroEnabled.12")
    );

    private String resolveContentType(Resource file, String filename) throws IOException {
        String lower = filename != null ? filename.toLowerCase(Locale.ROOT) : "";
        int dot = lower.lastIndexOf('.');
        if (dot >= 0) {
            String ext = lower.substring(dot);
            String mapped = EXTENSION_CONTENT_TYPES.get(ext);
            if (mapped != null) {
                return mapped;
            }
        }
        String probed = Files.probeContentType(file.getFile().toPath());
        return probed != null ? probed : "application/octet-stream";
    }

    private boolean isInlinePreviewable(String contentType) {
        return contentType.startsWith("image/")
                || "application/pdf".equals(contentType)
                || contentType.startsWith("text/plain");
    }

    @GetMapping("/{filename:.+}")
    public ResponseEntity<Resource> getFile(@PathVariable String filename) {
        try {
            // Cargar el archivo como recurso
            Resource file = documentStorageService.LoadAsResource(filename);

            // Verificar si el archivo existe
            if (file == null || !file.exists()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
            }

            // Determinar el tipo de contenido (con soporte explícito para Word, Excel, CSV, PDF e imágenes)
            String contentType = resolveContentType(file, filename);
            String safeFilename = filename.replace("\"", "");
            String disposition = (isInlinePreviewable(contentType) ? "inline" : "attachment")
                    + "; filename=\"" + safeFilename + "\"";

            // Responder con el archivo, su tipo de contenido y Content-Disposition
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_TYPE, contentType)
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                    .body(file);

        } catch (NoSuchFileException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error al cargar el archivo: " + filename, e);
        }
    }

    @PostMapping(consumes = {"multipart/form-data"})
    public ResponseEntity<List<Document>> saveDocument(DocumentRequest documentRequest)  {


        String path = documentStorageService.Store(documentRequest.getFile(), documentRequest.getProduct_id());
        Document document = new Document();
        // Establecer la fecha formateada
        DateTimeFormatter dateFormatter = DateTimeFormatter.ofPattern("MM-dd-yy");
        String formattedDate = LocalDate.now().format(dateFormatter);

        // Establecer la hora formateada
        DateTimeFormatter timeFormatter = DateTimeFormatter.ofPattern("HH:mm:ss");
        String formattedTime = LocalTime.now().format(timeFormatter);

        document.setDate(formattedDate);  // Fecha formateada en MM-dd-yy
        document.setHour(formattedTime);  // Hora formateada en HH:mm:ss
        document.setTag(documentRequest.getTag());
        document.setName(path);
        document.setEnabled(1);
        document.setReport(documentRequest.isReport());
        document.setEquipment(documentRequest.getProduct_id());
        Document saved = documentRepository.save(document);

        List<Document> documents = documentRepository.findByEquipment(documentRequest.getProduct_id());

        if (documents.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(documents);
        }

        return ResponseEntity.ok(documents);


    }

    @DeleteMapping("/id/{id}")
    public ResponseEntity<Void> deleteDocumentById(@PathVariable Long id) {
        Document document = documentRepository.findById(id).orElse(null);
        if (document == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
        try {
            String docName = document.getName();
            long refs = docName != null ? documentRepository.countByName(docName) : 0L;
            documentRepository.delete(document);
            if (docName != null && refs <= 1L) {
                documentStorageService.delete(docName);
            }
            return ResponseEntity.noContent().build();
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error al eliminar el documento con ID: " + id, e);
        }
    }

    @DeleteMapping("/{filename:.+}")
    public ResponseEntity<Void> deleteDocument(@PathVariable String filename) {
        List<Document> matching = documentRepository.findAllByName(filename);
        if (matching == null || matching.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }
        try {
            documentRepository.deleteAll(matching);
            documentStorageService.delete(filename);
            return ResponseEntity.noContent().build();
        } catch (RuntimeException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error al eliminar el documento: " + filename, e);
        }
    }

}