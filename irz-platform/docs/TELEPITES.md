# Telepítés és üzemeltetés

> Az ingyenes változat, amelyben az IRZ a honlap részeként, a `/irz/` cím alatt fut: [`website/README.md`](../../website/README.md). Ez a leírás a saját szerveren való, teljes méretű telepítésről szól.

## Mire van szükség

1. **Egy kis szerver (VPS)**: 2 processzormag, 2 GB memória, 40 GB tárhely, Ubuntu vagy Debian. Az első néhány tucat tanulónak ez elég. Európai adatközpontot válassz.
2. **Egy domain vagy aldomain**, például `irz.sajatoldalam.hu`. Ennek „A” rekordja mutasson a szerver IP-címére.
3. **Nyitott 80-as és 443-as port.**

A HTTPS nem elhagyható: nélküle a böngésző nem engedi sem a telepítést, sem a mikrofont.

## Első telepítés

A szerveren, belépve:

```sh
# 1. Docker (egyszer)
curl -fsSL https://get.docker.com | sh

# 2. A program
git clone <a tároló címe> irz && cd irz/irz-platform/deploy

# 3. Beállítások
cp .env.example .env
sed -i "s/^IRZ_DB_PASSWORD=.*/IRZ_DB_PASSWORD=$(openssl rand -hex 24)/" .env
nano .env        # IRZ_DOMAIN, IRZ_CONTROLLER_NAME, IRZ_CONTROLLER_CONTACT
chmod 600 .env

# 4. Indítás
docker compose up -d --build
docker compose logs app | grep beallitas     # itt van az egyszer használatos beállítókód
```

Az első építés néhány perc, a tanúsítvány magától megérkezik. Nyisd meg a `https://a-te-domained/beallitas` oldalt, írd be a kódot, és hozd létre a tanári fiókodat. Ez az oldal ezután megszűnik.

Ha az adatbázis jelszavát később átírod a `.env` fájlban, az adatbázisban is meg kell változtatni; ezért inkább az elején állítsd be véglegesre.

## Mindennapi műveletek

Mindet a `deploy` mappából.

| Mit szeretnél | Parancs |
|---|---|
| Fut-e minden | `docker compose ps` |
| Mi történt | `docker compose logs --tail 100 app` |
| Frissítés | `git pull && docker compose pull --ignore-buildable && docker compose up -d --build` |
| Mentés most | `docker compose run --rm backup once` |
| Visszaállítás | `./restore.sh backups/irz-20261222-030000` |
| Elfelejtett tanári jelszó | `docker compose exec app /app/bin/irz reset-link tanar@cimed.hu` |
| Leállítás (az adat megmarad) | `docker compose down` |

A tanuló elfelejtett jelszavához nem kell a szerver: a tanár a tanítvány oldalán kér neki új hivatkozást.

> `docker compose down -v` **minden adatot töröl**. A `-v` csak akkor kell, ha tényleg elölről akarod kezdeni.

## Mentés

Minden éjjel 3 órakor (UTC) elkészül az adatbázis és a fájlok másolata a `deploy/backups` mappába, és 14 napig marad meg. Ez véd a téves törléstől és a hibás frissítéstől, **de nem véd attól, ha maga a szerver vész el**. Vidd el máshová is, például a saját gépedről naponta futtatva:

```sh
rsync -a --delete szerver:irz/irz-platform/deploy/backups/ ~/irz-mentesek/
```

A mentésben személyes adat van, a másolatot titkosított lemezen tartsd. A visszaállítás előtt a szkript elmenti a mostani állapotot is, így az is visszahozható.

## Beállítások

| Változó | Jelentés | Alap |
|---|---|---|
| `IRZ_DOMAIN` | A cím, `https://` nélkül | kötelező |
| `IRZ_DB_PASSWORD` | Az adatbázis jelszava | kötelező |
| `IRZ_SETUP_CODE` | Az első tanári fiók kódja; üresen a szerver talál ki egyet és a naplóba írja | üres |
| `IRZ_CONTROLLER_NAME`, `IRZ_CONTROLLER_CONTACT` | Az adatkezelő, az adatvédelmi tájékoztatóban látszik | üres |
| `IRZ_MAX_UPLOAD_MB` | Egy fájl legnagyobb mérete | 80 |
| `IRZ_LEARNER_QUOTA_MB` | Egy tanuló összes fájlja | 2048 |
| `IRZ_AI_…` | Lásd lent | kikapcsolva |

A honlappal közös üzemhez, Docker Compose nélkül:

| Változó | Jelentés | Alap |
|---|---|---|
| `IRZ_LINK_KEY` | A honlappal közös kulcs; ha ki van töltve, a szerver másnak nem válaszol | üres |
| `IRZ_STORE_URL` | A honlap tára; ide kerülnek a fájlok és a napi mentések | üres, a saját lemezre ment |
| `IRZ_BACKUP_KEEP` | Hány napig maradjon meg egy mentés a tárban | 14 |
| `IRZ_RESTORE` | Egy mentés neve; a következő induláskor egyszer visszateszi | üres |
| `IRZ_DB_POOL` | Egyszerre nyitott adatbázis-kapcsolatok | 10 |

### Mesterséges intelligencia bekapcsolása

Elhagyható. Nélküle a feladatvázlatokat beépített szabályok készítik.

```sh
IRZ_AI_PROVIDER=claude          # vagy: chat, bármely chat-completions szolgáltatóhoz
IRZ_AI_KEY=…
IRZ_AI_MODEL=…                  # a szolgáltató dokumentációjában szereplő modellnév
IRZ_AI_URL=                     # csak „chat” esetén, a /v1-ig
IRZ_AI_MONTHLY_BUDGET=10        # havi keret
IRZ_AI_INPUT_PRICE=…            # egymillió bemeneti token ára, ugyanabban a pénznemben
IRZ_AI_OUTPUT_PRICE=…
```

Az árakat töltsd ki, mert ebből számolja a szerver, mikor fogy el a havi keret. Utána: `docker compose up -d`.

## Ha valami nem megy

| Jelenség | Ok és teendő |
|---|---|
| Nem jön tanúsítvány | A domain még nem a szerverre mutat, vagy zárva a 80-as port. `docker compose logs web` |
| „Ez a kérés nem innen érkezett” jellegű hiba | Az `IRZ_DOMAIN` nem egyezik a megnyitott címmel |
| Nem lehet telepíteni telefonon | Csak HTTPS-en megy. iPhone-on a Safari megosztás menüjében: „Főképernyőhöz adás” |
| Nincs mikrofon | A böngésző webhelybeállításaiban engedélyezni kell |
| Elfogyott a hely | `docker system prune` felszabadítja a régi építéseket, az adatokhoz nem nyúl |

## Más elhelyezés

Bármely szolgáltatónál fut, amely Docker-képet, PostgreSQL-adatbázist (a próbák 18-as változattal futottak) és **tartós lemezt** ad. A képet a tároló gyökeréből kell építeni (`docker build -f irz-platform/deploy/Dockerfile .`), a lemezt a `/data` útvonalra kell csatolni. Beállítandó: `IRZ_PUBLIC_URL`, `IRZ_DB_URL` (`jdbc:postgresql://…`), `IRZ_DB_USER`, `IRZ_DB_PASSWORD` (vagy egyben, `postgresql://felhasználó:jelszó@gép/név` alakban), fordított proxy mögött `IRZ_TRUST_PROXY=true`. Az adatbázis-felhasználónak tudnia kell szerepkört létrehozni (`CREATEROLE`), vagy az `irz_app` szerepkört előre létre kell hozni és neki odaadni.
