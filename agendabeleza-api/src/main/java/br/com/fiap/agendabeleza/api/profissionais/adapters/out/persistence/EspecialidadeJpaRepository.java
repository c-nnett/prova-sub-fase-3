package br.com.fiap.agendabeleza.api.profissionais.adapters.out.persistence;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Consultas do catálogo de especialidades.
 */
interface EspecialidadeJpaRepository extends JpaRepository<EspecialidadeJpaEntity, UUID> {
}
