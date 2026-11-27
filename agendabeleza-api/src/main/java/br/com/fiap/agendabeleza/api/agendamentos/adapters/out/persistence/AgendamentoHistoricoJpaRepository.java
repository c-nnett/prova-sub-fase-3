package br.com.fiap.agendabeleza.api.agendamentos.adapters.out.persistence;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Acesso à tabela {@code agendamento_historico}, onde o adaptador grava as alterações pendentes de cada
 * agendamento salvo.
 */
interface AgendamentoHistoricoJpaRepository extends JpaRepository<AgendamentoHistoricoJpaEntity, UUID> {

	List<AgendamentoHistoricoJpaEntity> findByAgendamentoIdOrderByOcorridoEm(UUID agendamentoId);

}
