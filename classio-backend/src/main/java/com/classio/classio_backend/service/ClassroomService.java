package com.classio.classio_backend.service;

import com.classio.classio_backend.entity.Classroom;
import com.classio.classio_backend.repository.ClassroomRepository;
import com.classio.classio_backend.repository.EnrollmentRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Random;

@Service
public class ClassroomService {

    private final ClassroomRepository classroomRepository;
    private final EnrollmentRepository enrollmentRepository;
    private final Random random = new Random();

    public ClassroomService(ClassroomRepository classroomRepository, EnrollmentRepository enrollmentRepository) {
        this.classroomRepository = classroomRepository;
        this.enrollmentRepository = enrollmentRepository;
    }

    public List<Classroom> getAllClassrooms() {
        return classroomRepository.findAllByOrderByIdDesc();
    }

    public Classroom getById(Long id) {
        return classroomRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Classroom not found"));
    }

    public Classroom getByCode(String classCode) {
        if (classCode == null || classCode.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Class code is required");
        }
        return classroomRepository.findByClassCodeIgnoreCase(classCode.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No classroom found with code: " + classCode));
    }

    @Transactional
    public Classroom createClassroom(Classroom incoming) {
        if (incoming.getName() == null || incoming.getName().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Classroom name is required");
        }
        incoming.setId(null);
        incoming.setName(incoming.getName().trim());
        if (incoming.getTeacherEmail() != null) {
            incoming.setTeacherEmail(incoming.getTeacherEmail().trim().toLowerCase());
        }

        String code = incoming.getClassCode();
        if (code == null || code.trim().isEmpty()) {
            code = generateUniqueCode(incoming.getName());
        } else {
            code = code.trim().toUpperCase();
            if (classroomRepository.existsByClassCodeIgnoreCase(code)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Class code already exists: " + code);
            }
        }
        incoming.setClassCode(code);
        incoming.setStudentCount(0);
        return classroomRepository.save(incoming);
    }

    @Transactional
    public void deleteClassroom(Long id) {
        if (!classroomRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Classroom not found");
        }
        enrollmentRepository.deleteByClassroomId(id);
        classroomRepository.deleteById(id);
    }

    private String generateUniqueCode(String name) {
        String letters = name.replaceAll("[^A-Za-z]", "").toUpperCase();
        String prefix = letters.length() >= 3 ? letters.substring(0, 3) : (letters.isEmpty() ? "CLS" : letters);
        for (int i = 0; i < 30; i++) {
            String candidate = prefix + "-" + (100 + random.nextInt(900));
            if (!classroomRepository.existsByClassCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return prefix + "-" + (System.currentTimeMillis() % 10000);
    }
}