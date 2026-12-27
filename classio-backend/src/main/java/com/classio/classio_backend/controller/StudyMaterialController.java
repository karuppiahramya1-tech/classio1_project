package com.classio.classio_backend.controller;

import com.classio.classio_backend.entity.StudyMaterial;
import com.classio.classio_backend.service.StudyMaterialService;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/materials")
public class StudyMaterialController {

    private final StudyMaterialService materialService;

    public StudyMaterialController(StudyMaterialService materialService) {
        this.materialService = materialService;
    }

    @GetMapping("/classroom/{classroomId}")
    public List<StudyMaterial> getByClassroom(@PathVariable("classroomId") Long classroomId) {
        return materialService.getByClassroom(classroomId);
    }

    @PostMapping("/upload")
    public ResponseEntity<StudyMaterial> upload(
            @RequestParam("classroomId") Long classroomId,
            @RequestParam("title") String title,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "uploadedBy", required = false) String uploadedBy,
            @RequestParam("file") MultipartFile file) {
        StudyMaterial saved = materialService.uploadMaterial(classroomId, title, description, uploadedBy, file);
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @GetMapping("/{id}/file")
    public ResponseEntity<Resource> viewFile(@PathVariable("id") Long id) {
        return serveMaterial(id, "inline");
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<Resource> downloadFile(@PathVariable("id") Long id) {
        return serveMaterial(id, "attachment");
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id) {
        materialService.deleteMaterial(id);
        return ResponseEntity.noContent().build();
    }

    private ResponseEntity<Resource> serveMaterial(Long id, String disposition) {
        StudyMaterial material = materialService.getById(id);
        Resource resource = materialService.loadFileResource(material);

        String ct = material.getContentType();
        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        try {
            if (ct != null && !ct.trim().isEmpty()) {
                mediaType = MediaType.parseMediaType(ct);
            } else if (material.getFileName() != null && material.getFileName().toLowerCase().endsWith(".pdf")) {
                mediaType = MediaType.APPLICATION_PDF;
            }
        } catch (Exception ignored) {
        }

        String safeHeaderName = (material.getFileName() == null ? "file" : material.getFileName())
                .replaceAll("[\"\\r\\n]", "_");

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition + "; filename=\"" + safeHeaderName + "\"")
                .body(resource);
    }
}