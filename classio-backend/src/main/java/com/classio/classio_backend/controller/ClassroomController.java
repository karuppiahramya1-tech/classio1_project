package com.classio.classio_backend.controller;

import com.classio.classio_backend.entity.Classroom;
import com.classio.classio_backend.service.ClassroomService;
import com.classio.classio_backend.service.StudyMaterialService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/classrooms")
public class ClassroomController {

    private final ClassroomService classroomService;
    private final StudyMaterialService studyMaterialService;

    public ClassroomController(ClassroomService classroomService, StudyMaterialService studyMaterialService) {
        this.classroomService = classroomService;
        this.studyMaterialService = studyMaterialService;
    }

    @GetMapping
    public List<Classroom> getAll() {
        return classroomService.getAllClassrooms();
    }

    @GetMapping("/{id}")
    public Classroom getById(@PathVariable("id") Long id) {
        return classroomService.getById(id);
    }

    @GetMapping("/code/{classCode}")
    public Classroom getByCode(@PathVariable("classCode") String classCode) {
        return classroomService.getByCode(classCode);
    }

    @PostMapping
    public ResponseEntity<Classroom> create(@RequestBody Classroom classroom) {
        return ResponseEntity.status(HttpStatus.CREATED).body(classroomService.createClassroom(classroom));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id) {
        studyMaterialService.deleteAllForClassroom(id);
        classroomService.deleteClassroom(id);
        return ResponseEntity.noContent().build();
    }
}