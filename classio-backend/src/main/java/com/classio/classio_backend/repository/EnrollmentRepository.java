package com.classio.classio_backend.repository;

import com.classio.classio_backend.entity.Enrollment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {
    Optional<Enrollment> findByClassroomIdAndStudentEmailIgnoreCase(Long classroomId, String studentEmail);
    List<Enrollment> findByClassroomIdOrderByEnrolledAtDesc(Long classroomId);
    List<Enrollment> findByStudentEmailIgnoreCaseOrderByEnrolledAtDesc(String studentEmail);
    void deleteByClassroomId(Long classroomId);
}