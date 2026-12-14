import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ENV, type Env } from './config/env.js';

/** Configuração HTTP compartilhada entre o servidor e os testes. */
export function setupApp(app: INestApplication): void {
  const env = app.get<Env>(ENV);
  app.use(helmet());
  app.enableCors({ origin: [env.WEB_ORIGIN] });
  app.enableShutdownHooks();

  const document = new DocumentBuilder()
    .setTitle('PayFlow API')
    .setDescription('Projeto de portfólio. Ambiente de testes: nenhum pagamento real é processado.')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, document));
}
