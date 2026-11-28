package br.com.fiap.agendabeleza.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Ponto de entrada da AgendaBeleza API. Os módulos de negócio registram os próprios casos de uso nas classes
 * {@code *Config} do pacote {@code infrastructure} de cada um.
 */
@SpringBootApplication
public class AgendaBelezaApplication {

	public static void main(String[] args) {
		SpringApplication.run(AgendaBelezaApplication.class, args);
	}

}
