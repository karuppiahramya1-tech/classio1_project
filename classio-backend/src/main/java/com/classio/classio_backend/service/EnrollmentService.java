package com.classio.classio_backend.service;

import com.classio.classio_backend.entity.Classroom;
import com.classio.classio_backend.entity.Enrollment;
import com.classio.classio_backend.repository.ClassroomRepository;
import com.classio.classio_backend.repository.EnrollmentRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class EnrollmentService {

    private final EnrollmentRepository enrollmentRepository;
    private final ClassroomRepository classroomRepository;

    public EnrollmentService(EnrollmentRepository enrollmentRepository, ClassroomRepository classroomRepository) {
        this.enrollmentRepository = enrollmentRepository;
        this.classroomRepository = classroomRepository;
    }

    @Transactional
    public Map<String, Object> joinClassroom(String classCode, String studentEmail, String studentName) {
        if (classCode == null || classCode.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Class code is required");
        }
        if (studentEmail == null || studentEmail.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Student email is required");
        }

        String code = classCode.trim().toUpperCase();
        String email = studentEmail.trim().toLowerCase();
        String name = (studentName == null || studentName.trim().isEmpty()) ? email.split("@")[0] : studentName.trim();

        Classroom classroom = classroomRepository.findByClassCodeIgnoreCase(code)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No classroom found for code: " + code));

        Optional<Enrollment> existing = enrollmentRepository
                .findByClassroomIdAndStudentEmailIgnoreCase(classroom.getId(), email);

        Map<String, Object> result = new LinkedHashMap<>();
        if (existing.isPresent()) {
            result.put("alreadyEnrolled", true);
            result.put("message", "Already enrolled in " + classroom.getName());
            result.put("enrollment", existing.get());
            result.put("classroom", classroom);
            return result;
        }

        Enrollment enrollment = new Enrollment();
        enrollment.setClassroomId(classroom.getId());
        enrollment.setStudentEmail(email);
        enrollment.setStudentName(name);
        Enrollment saved = enrollmentRepository.save(enrollment);

        int currentCount = classroom.getStudentCount();
        classroom.setStudentCount(currentCount + 1);
        Classroom updatedClassroom = classroomRepository.save(classroom);

        result.put("alreadyEnrolled", false);
        result.put("message", "Joined " + updatedClassroom.getName());
        result.put("enrollment", saved);
        result.put("classroom", updatedClassroom);
        return result;
    }

    @Transactional
    public Map<String, Object> leaveClassroom(Long classroomId, String studentEmail) {
        if (studentEmail == null || studentEmail.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Student email is required");
        }
        String email = studentEmail.trim().toLowerCase();

        Classroom classroom = classroomRepository.findById(classroomId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Classroom not found"));

        Optional<Enrollment> existing = enrollmentRepository
                .findByClassroomIdAndStudentEmailIgnoreCase(classroomId, email);

        Map<String, Object> result = new LinkedHashMap<>();
        if (existing.isPresent()) {
            enrollmentRepository.delete(existing.get());
            int currentCount = classroom.getStudentCount();
            classroom.setStudentCount(Math.max(0, currentCount - 1));
            classroom = classroomRepository.save(classroom);
            result.put("removed", true);
            result.put("message", "Left " + classroom.getName());
        } else {
            result.put("removed", false);
            result.put("message", "Enrollment record not found");
        }
        result.put("classroom", classroom);
        return result;
    }

    public List<Enrollment> getEnrollmentsForClassroom(Long classroomId) {
        return enrollmentRepository.findByClassroomIdOrderByEnrolledAtDesc(classroomId);
    }

    public List<Classroom> getEnrolledClassrooms(String studentEmail) {
        if (studentEmail == null || studentEmail.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Student email is required");
        }
        String email = studentEmail.trim().toLowerCase();
        List<Enrollment> rows = enrollmentRepository.findByStudentEmailIgnoreCaseOrderByEnrolledAtDesc(email);
        List<Classroom> classrooms = new ArrayList<>();
        for (Enrollment row : rows) {
            classroomRepository.findById(row.getClassroomId()).ifPresent(classrooms::add);
        }
        return classrooms;
    }
}