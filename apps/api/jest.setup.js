// O @nestjs/throttler é CommonJS e faz require() do Nest, que é ESM. Carregar o Nest antes evita
// o erro de ciclo do Jest; no Node, fora dos testes, isso não acontece.
import 'reflect-metadata';
import '@nestjs/common';
import '@nestjs/core';
