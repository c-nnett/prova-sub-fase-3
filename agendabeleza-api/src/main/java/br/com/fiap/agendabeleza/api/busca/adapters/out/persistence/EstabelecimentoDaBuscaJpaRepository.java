package br.com.fiap.agendabeleza.api.busca.adapters.out.persistence;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.repository.Repository;

/**
 * Repositório somente leitura da busca: executa as {@code Specification} montadas a partir dos filtros.
 */
interface EstabelecimentoDaBuscaJpaRepository extends Repository<EstabelecimentoDaBuscaJpaEntity, UUID>,
		JpaSpecificationExecutor<EstabelecimentoDaBuscaJpaEntity> {
}
