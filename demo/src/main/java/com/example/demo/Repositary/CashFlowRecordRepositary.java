package com.example.demo.Repositary;

import com.example.demo.Entity.CashFlowRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CashFlowRecordRepositary extends JpaRepository<CashFlowRecord, Long> {
    List<CashFlowRecord> findByStartupIdOrderByMonthYearAsc(Long startupId);
    Optional<CashFlowRecord> findByStartupIdAndMonthYear(Long startupId, String monthYear);
    void deleteByStartupId(Long startupId);
}
