# Vigia La Juana v4 — fonte pronta para assinatura

**Este diretório é um candidato à atualização, não uma atualização assinada.** O
`vigia-latest.json` da raiz permanece na v3 até o responsável pela chave original
assinar e publicar a v4. Não recriar a chave. Não enviar a chave privada ao GitHub.

- Emissão em primeiro plano → sair para Home, HDMI, canal ou outro app suspende o vigia.
- Enquanto a TV estiver ligada, a saída manual permanece mesmo se o POS reiniciar.
- Abrir Mundo Comida TV manualmente retoma a vigilância.
- Ao observar standby/desligado e depois Active, o vigia inicia o player.
- Se a TV ficar inacessível a nível TCP por pelo menos 120 segundos e retornar
  com energia Active, trata como provável desligamento total. Uma falha prolongada
  de rede pode ser indistinguível de corte de energia; uma falha curta não rearma.
- Uma resposta vazia ou erro de permissão nunca autoriza abrir o app.
- A permissão SSAP READ_POWER_STATE pode exigir aceitação única na TV.
  As chaves existentes e a configuração de emparelhamento permanecem em ProgramData.
- Uma única instância v4 por computador; encerre cópias antigas do vigia.
- Confirme no log do POS que ambas as TVs retornam energia='Active' antes do teste.

## Publicação

Baixe **exatamente** `watchdog/v4/ssap-watchdog.ps1`. No PC que já guarda a
chave privada original (pasta vigia-assinatura), use o publicador existente para
assinar os bytes como versão 4. Formato JSON: `version: 4`, `script` e `sig`
em Base64. A assinatura RSA PKCS#1 v1.5 SHA-256 cobre o prefixo UTF-8
`vigia-tv-lajuana v=4\n` seguido imediatamente dos bytes originais do script.
A chave pública embutida é idêntica à v3; não a substitua.

Publique o manifesto assinado na raiz como `vigia-latest.json`, e, se
necessário, na pasta de Drive de atualizações como `vigia-v4.json`. O vigia
v3 verifica ao iniciar e a cada seis horas. Para antecipar a verificação,
reinicie somente a tarefa agendada VigiaTVLaJuana no POS.

## Validação

`powershell -NoProfile -File watchdog/v4/test-state.ps1` (simulação sem TVs).

No restaurante, primeiro confirme numa TV: OK → Salir de la aplicación →
confirmar saída (ou HOME do controle); esperar pelo menos 30 segundos, trocar
para HDMI, abrir novamente manualmente. Depois sair e desligar/ligar pelo
controle; confirmar início automático. Repetir na outra TV. Validar também
corte de energia prolongado. Se a atualização não oferecer estado de energia
ou apresentar pedidos repetidos, não insistir: interromper a tarefa e verificar
o log e as permissões antes de reativá-la. Não é necessário reinstalar o IPK
para as alterações do player hospedado.
