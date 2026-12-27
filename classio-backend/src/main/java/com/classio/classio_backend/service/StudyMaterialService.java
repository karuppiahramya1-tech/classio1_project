package com.classio.classio_backend.service;

import com.classio.classio_backend.entity.StudyMaterial;
import com.classio.classio_backend.repository.ClassroomRepository;
import com.classio.classio_backend.repository.StudyMaterialRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.UUID;

@Service
public class StudyMaterialService {

    private final StudyMaterialRepository materialRepository;
    private final ClassroomRepository classroomRepository;

    @Value("${classio.upload-dir:D:/classio_2/uploads}")
    private String uploadDir;

    public StudyMaterialService(StudyMaterialRepository materialRepository, ClassroomRepository classroomRepository) {
        this.materialRepository = materialRepository;
        this.classroomRepository = classroomRepository;
    }

    public List<StudyMaterial> getByClassroom(Long classroomId) {
        return materialRepository.findByClassroomIdOrderByUploadedAtDesc(classroomId);
    }

    public StudyMaterial getById(Long id) {
        return materialRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Study material not found"));
    }

    @Transactional
    public StudyMaterial uploadMaterial(Long classroomId, String title, String description, String uploadedBy, MultipartFile file) {
        if (!classroomRepository.existsById(classroomId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Classroom not found");
        }
        if (title == null || title.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Material title is required");
        }
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please attach a file");
        }

        try {
            Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
            Files.createDirectories(root);

            String rawName = file.getOriginalFilename() == null ? "file" : StringUtils.cleanPath(file.getOriginalFilename());
            String originalName = Paths.get(rawName).getFileName().toString();
            String safeName = originalName.replaceAll("[^a-zA-Z0-9._-]", "_");
            String storedName = UUID.randomUUID().toString() + "_" + safeName;

            Path target = root.resolve(storedName).normalize();
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
            }

            StudyMaterial material = new StudyMaterial();
            material.setClassroomId(classroomId);
            material.setTitle(title.trim());
            material.setDescription(description == null ? "" : description.trim());
            material.setFileName(originalName);
            material.setStoredFileName(storedName);
            material.setContentType(file.getContentType());
            material.setFileSize(file.getSize());
            material.setUploadedBy(uploadedBy == null || uploadedBy.trim().isEmpty() ? "Teacher" : uploadedBy.trim());
            return materialRepository.save(material);
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to save file: " + ex.getMessage());
        }
    }

    public Resource loadFileResource(StudyMaterial material) {
        if (material.getStoredFileName() == null || material.getStoredFileName().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No file is attached to this material");
        }
        try {
            Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
            Path filePath = root.resolve(material.getStoredFileName()).normalize();
            if (!filePath.startsWith(root)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Invalid file path");
            }
            Resource resource = new UrlResource(filePath.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found on disk");
            }
            return resource;
        } catch (MalformedURLException ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not read file");
        }
    }

    @Transactional
    public void deleteMaterial(Long id) {
        StudyMaterial material = getById(id);
        deleteDiskFileQuietly(material.getStoredFileName());
        materialRepository.deleteById(id);
    }

    @Transactional
    public void deleteAllForClassroom(Long classroomId) {
        List<StudyMaterial> materials = materialRepository.findByClassroomId(classroomId);
        for (StudyMaterial m : materials) {
            deleteDiskFileQuietly(m.getStoredFileName());
        }
        materialRepository.deleteByClassroomId(classroomId);
    }

    private void deleteDiskFileQuietly(String storedFileName) {
        if (storedFileName == null || storedFileName.trim().isEmpty()) return;
        try {
            Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
            Files.deleteIfExists(root.resolve(storedFileName).normalize());
        } catch (IOException ignored) {
        }
    }
}