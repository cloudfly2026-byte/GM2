package com.app.starter1.persistence.services;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class FileSystemStorageServiceTest {

    @TempDir
    Path tempDir;

    @Test
    void storePrefixesProductIdSanitizesSpacesAndLoadsResource() throws Exception {
        FileSystemStorageService service = new FileSystemStorageService();
        ReflectionTestUtils.setField(service, "mediaLocation", tempDir.toString());
        service.init();

        MockMultipartFile file = new MockMultipartFile(
                "file", "foto equipo nueva.jpg", "image/jpeg", "abc".getBytes()
        );

        String savedName = service.Store(file, 49L);
        assertEquals("49_foto_equipo_nueva.jpg", savedName);
        assertTrue(Files.exists(tempDir.resolve(savedName)));

        Resource loaded = service.LoadAsResource(savedName);
        assertNotNull(loaded);
        assertTrue(loaded.exists());
    }

    @Test
    void loadAsResourceReturnsNullWhenMissingOrTraversal() throws Exception {
        FileSystemStorageService service = new FileSystemStorageService();
        ReflectionTestUtils.setField(service, "mediaLocation", tempDir.toString());
        service.init();

        assertNull(service.LoadAsResource("no_existe.jpg"));
        assertNull(service.LoadAsResource("../secret.txt"));
        assertNull(service.LoadAsResource(""));
    }
}
