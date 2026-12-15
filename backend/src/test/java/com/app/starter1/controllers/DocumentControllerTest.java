package com.app.starter1.controllers;

import com.app.starter1.persistence.entity.Document;
import com.app.starter1.persistence.repository.DocumentRepository;
import com.app.starter1.persistence.services.DocumentStorageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Path;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DocumentControllerTest {

    @TempDir
    Path tempDir;

    @Mock
    private DocumentStorageService documentStorageService;

    @Mock
    private DocumentRepository documentRepository;

    @InjectMocks
    private DocumentController documentController;

    @Test
    void getFileServesWordAndExcelWithProperMimeTypeAndAttachmentDisposition() throws Exception {
        DocumentStorageService realStorage = new DocumentStorageService();
        ReflectionTestUtils.setField(realStorage, "mediaLocation", tempDir.toString());
        realStorage.init();
        ReflectionTestUtils.setField(documentController, "documentStorageService", realStorage);

        String xlsxName = realStorage.Store(
                new MockMultipartFile("file", "reporte calibracion.xlsx", "application/octet-stream", "excel".getBytes()),
                17L
        );
        String docxName = realStorage.Store(
                new MockMultipartFile("file", "acta entrega.docx", "application/octet-stream", "word".getBytes()),
                17L
        );

        ResponseEntity<Resource> xlsxRes = documentController.getFile(xlsxName);
        assertEquals(HttpStatus.OK, xlsxRes.getStatusCode());
        assertEquals(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                xlsxRes.getHeaders().getFirst(HttpHeaders.CONTENT_TYPE)
        );
        assertTrue(xlsxRes.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION).startsWith("attachment;"));

        ResponseEntity<Resource> docxRes = documentController.getFile(docxName);
        assertEquals(HttpStatus.OK, docxRes.getStatusCode());
        assertEquals(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                docxRes.getHeaders().getFirst(HttpHeaders.CONTENT_TYPE)
        );
        assertTrue(docxRes.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION).startsWith("attachment;"));
    }

    @Test
    void deleteDocumentByIdKeepsPhysicalFileWhenAnotherRecordSharesFilename() {
        Document doc = Document.builder().id(363).name("17_100-201937286.pdf").tag("2026-11-25").build();
        when(documentRepository.findById(363L)).thenReturn(Optional.of(doc));
        when(documentRepository.countByName("17_100-201937286.pdf")).thenReturn(3L);

        ResponseEntity<Void> res = documentController.deleteDocumentById(363L);

        assertEquals(HttpStatus.NO_CONTENT, res.getStatusCode());
        verify(documentRepository).delete(doc);
        verify(documentStorageService, never()).delete(anyString());
    }

    @Test
    void deleteDocumentByFilenameHandlesMultipleRowsWithSameName() {
        Document doc1 = Document.builder().id(1).name("17_dup.pdf").build();
        Document doc2 = Document.builder().id(2).name("17_dup.pdf").build();
        when(documentRepository.findAllByName("17_dup.pdf")).thenReturn(List.of(doc1, doc2));

        ResponseEntity<Void> res = documentController.deleteDocument("17_dup.pdf");

        assertEquals(HttpStatus.NO_CONTENT, res.getStatusCode());
        verify(documentRepository).deleteAll(List.of(doc1, doc2));
        verify(documentStorageService).delete("17_dup.pdf");
    }
}
