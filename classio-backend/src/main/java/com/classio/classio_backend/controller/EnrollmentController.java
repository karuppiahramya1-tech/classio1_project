package com.classio.classio_backend.controller;

import com.classio.classio_backend.entity.Classroom;
import com.classio.classio_backend.entity.Enrollment;
import com.classio.classio_backend.service.EnrollmentService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/enrollments")
public class EnrollmentController {

    private final EnrollmentService enrollmentService;

    public EnrollmentController(EnrollmentService enrollmentService) {
        this.enrollmentService = enrollmentService;
    }

    @PostMapping("/join")
    public ResponseEntity<Object> join(@RequestBody Map<String, String> body) {
        Map<String, Object> result = enrollmentService.joinClassroom(
                body.get("classCode"),
                body.get("studentEmail"),
                body.get("studentName")
        );
        boolean already = Boolean.TRUE.equals(result.get("alreadyEnrolled"));
        return ResponseEntity.status(already ? HttpStatus.OK : HttpStatus.CREATED).body(result);
    }

    @GetMapping("/classroom/{classroomId}")
    public List<Enrollment> getByClassroom(@PathVariable("classroomId") Long classroomId) {
        return enrollmentService.getEnrollmentsForClassroom(classroomId);
    }

    @GetMapping("/student")
    public List<Classroom> getByStudentParam(@RequestParam("email") String email) {
        return enrollmentService.getEnrolledClassrooms(email);
    }

    @GetMapping("/student/{email:.+}")
    public List<Classroom> getByStudentPath(@PathVariable("email") String email) {
        return enrollmentService.getEnrolledClassrooms(email);
    }

    @DeleteMapping
    public ResponseEntity<Object> leave(
            @RequestParam("classroomId") Long classroomId,
            @RequestParam("studentEmail") String studentEmail) {
        return ResponseEntity.ok(enrollmentService.leaveClassroom(classroomId, studentEmail));
    }
}