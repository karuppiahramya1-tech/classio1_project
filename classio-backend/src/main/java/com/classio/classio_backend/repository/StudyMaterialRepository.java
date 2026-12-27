package com.classio.classio_backend.repository;

import com.classio.classio_backend.entity.StudyMaterial;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StudyMaterialRepository extends JpaRepository<StudyMaterial, Long> {
    List<StudyMaterial> findByClassroomIdOrderByUploadedAtDesc(Long classroomId);
    List<StudyMaterial> findByClassroomId(Long classroomId);
    void deleteByClassroomId(Long classroomId);
}