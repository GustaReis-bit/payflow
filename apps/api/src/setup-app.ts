import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ENV, type Env } from './config/env.js';
import { validationPipe } from './common/validation.js';

/** Configuração HTTP compartilhada entre o servidor e os testes. */
export function setupApp(app: INestApplication): void {
  const env = app.get<Env>(ENV);
  app.use(helmet());
  app.use(cookieParser());
  // credentials: o refresh token viaja em cookie httpOnly.
  app.enableCors({ origin: [env.WEB_ORIGIN], credentials: true });
  app.useGlobalPipes(validationPipe);
  app.enableShutdownHooks();

  const document = new DocumentBuilder()
    .setTitle('PayFlow API')
    .setDescription('Projeto de portfólio. Ambiente de testes: nenhum pagamento real é processado.')
    .setVersion('0.5.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, document));
}
