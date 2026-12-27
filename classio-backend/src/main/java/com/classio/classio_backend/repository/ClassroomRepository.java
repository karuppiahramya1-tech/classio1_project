package com.classio.classio_backend.repository;

import com.classio.classio_backend.entity.Classroom;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ClassroomRepository extends JpaRepository<Classroom, Long> {
    Optional<Classroom> findByClassCodeIgnoreCase(String classCode);
    boolean existsByClassCodeIgnoreCase(String classCode);
    List<Classroom> findAllByOrderByIdDesc();
}