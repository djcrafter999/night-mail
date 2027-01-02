# Night Mail: launch checklist

From an empty server to a night that friends can play, and what to do when
something goes wrong. Written for the owner, who types these commands on the
server. **Nothing is deployed until the owner says yes.**

It uses Docker, because that is what was rehearsed, on 2026-12-31 on engine 1.4.0:
see "What was rehearsed" at the end. The files in `deploy/` are the engine's, for this
game's name. The systemd files there are a second way, not rehearsed here.

## 1. Before the day

**In this repository**

- [ ] The engine upgrade is on `main`. On 1.4.0 the login page says "Flagstone"
  and not "Night Mail" (issue 116), a phone shows the page shrunk (151), and players
  must press Play again after every restart (185).
- [ ] The crew-size table is settled (issue 65).
- [ ] After the upgrade: `node tests/load/run.ts` and `node tests/restart/run.ts`
  pass, and the rehearsal below is done once more.
- [ ] CI is green on `main`.
- [ ] Better before than after, but not needed: a crew of people who have never
  seen the game plays one night, and somebody listens to the horn with closed
  eyes (issue 175). So far only bots have played whole nights.

**Only the owner can do these**

- [ ] **Rent a server:** Linux (Ubuntu 24.04 or Debian 13), 2 processor cores, 2 GB of memory or more,
  25 GB of disk, **near the players**: a round trip under 100 ms (issue 190). 100 players at once took up to 906 MB; building an update needs
  about 500 MB more. 4 GB leaves room.
- [ ] **Choose the address,** such as `play.example.com`, and point its `A` record at
  the server (and `AAAA`, if the server has IPv6). Do it a day early.
- [ ] **Open ports** 80 and 443 (TCP) and 443 (UDP), and 22 for yourself. No others.
- [ ] **Decide who gets the address.** Anybody who has it can make an account. There is
  no invitation list.
- [ ] **Say yes to deploying.**

Good to know: a forgotten password cannot be reset, because the engine has no command for it. One
internet connection can make 10 accounts an hour and hold 16 open games.

## 2. Set up the server

As root. Install Docker Engine with its Compose plugin first:
<https://docs.docker.com/engine/install/>.

Keep Docker's logs from filling the disk, and start it with the machine:

```sh
echo '{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "5" } }' > /etc/docker/daemon.json
systemctl restart docker && systemctl enable docker
```

(If `daemon.json` is there already, add the two settings to it by hand.)

Get the game and start it, with your own address in the second line:

```sh
git clone https://github.com/djcrafter999/night-mail /srv/night-mail && cd /srv/night-mail
echo "DOMAIN=play.example.com" > deploy/.env
docker compose -f deploy/compose.yaml up -d --build --wait
```

Every command from here on is typed in `/srv/night-mail`.

## 3. Check it

- [ ] `docker compose -f deploy/compose.yaml ps` lists `caddy` and `game`, and the
  game is "healthy".
- [ ] `https://<address>/health` answers `"ok":true` and `"mode":"production"`, and
  the browser shows no certificate warning.
- [ ] `http://<address>` goes to `https`, and `http://<address>:3000` does not answer.
- [ ] Make your account and character in the browser. Then make yourself admin, with your
  account's name:

  ```sh
  docker compose -f deploy/compose.yaml exec game npx flagstone admin setrole <account> admin
  ```

- [ ] With a second person on another connection: make a crew, run A Fine Night to
  the quay, and see the way-bill, the lamp and the best-crews board. Listen for the horn.
- [ ] Open the page on a phone.
- [ ] Restart (`docker compose -f deploy/compose.yaml restart`), log in again, and find
  the lamp still there.

## 4. Backups, before anybody is invited

Make one by hand, and see `"ok":true`:

```sh
docker compose -f deploy/compose.yaml exec -T game npx flagstone db backup --json
```

Then one each night, kept for 14 days, and copied out of Docker. `crontab -e`:

```
17 4 * * * cd /srv/night-mail && docker compose -f deploy/compose.yaml exec -T game npx flagstone db backup --json >> /var/log/night-mail-backup.log 2>&1
37 4 * * * cd /srv/night-mail && mkdir -p /root/night-mail-backups && docker compose -f deploy/compose.yaml cp game:/game/data/backups/. /root/night-mail-backups/
47 4 * * * cd /srv/night-mail && docker compose -f deploy/compose.yaml exec -T game find data/backups -name '*.db' -mtime +14 -delete
```

- [ ] Copy `/root/night-mail-backups` to another machine now and then, or turn on the
  host's own backups. A copy on the same disk is lost with the disk.
- [ ] Never put a backup inside `/srv/night-mail`. It holds the players' accounts, and the
  next update would build it into the game's image.
- [ ] Restore one (section 7) before you invite anybody. It is the only proof that they work.

## 5. Open the doors

- [ ] Have a free service watch `https://<address>/health` from outside and write to you when it stops
  answering. Docker alone does not notice every fault (section 8).
- [ ] Invite one or two crews first, and the rest a few days later.
- [ ] After the first evening, read how the runs ended, by night and crew size. The balance was set with
  bots, and these are the first real numbers (`docs/balance.md`):

  ```sh
  docker compose -f deploy/compose.yaml exec game npx flagstone admin run:log
  ```

Other commands for the first days: `inspect players` in place of `admin run:log` says who is
playing; `admin kick <player>` and `admin ban <account> 7d` keep somebody out; `admin run:end <player>`
ends a run that hangs. `admin help` lists the rest, and `modules/run/README.md`, "Commands", explains the game's own.

## 6. Updates, and going back

An update ends every run on the road and saves everything else, so look first who is playing.

```sh
docker compose -f deploy/compose.yaml exec game npx flagstone inspect players
docker compose -f deploy/compose.yaml exec -T game npx flagstone db backup --json
git rev-parse --short HEAD        # write this down: it is the way back
git pull
docker compose -f deploy/compose.yaml up -d --build --wait
```

The old game runs on until the new one is built, and then it is away for a second or two. If the new one does
not build, the old one stays.

**To go back,** with the version you wrote down:

```sh
git checkout <version>
docker compose -f deploy/compose.yaml up -d --build --wait
```

`git checkout main` before the next update. If the update brought a new engine, it may
have changed the database too, and the old game then refuses to start: go back and restore the backup you made
before it.

Every few updates, `docker builder prune -f` frees the disk. Three builds left 3 GB behind.

## 7. Restore a backup

**Everything since the backup is lost.** The steps delete what is left of the old
database first. Without that, its last changes come back into the backup without a word.
A mistyped name stops them before anything is deleted.

```sh
ls /root/night-mail-backups
docker compose -f deploy/compose.yaml stop game
docker compose -f deploy/compose.yaml cp /root/night-mail-backups/<backup>.db game:/game/data/restore.db
docker compose -f deploy/compose.yaml run --rm --no-deps --user root game sh -ec '
  test -s data/restore.db
  rm -f data/night-mail.db-wal data/night-mail.db-shm
  mv -f data/restore.db data/night-mail.db
  chown node:node data/night-mail.db
'
docker compose -f deploy/compose.yaml start game
```

Then log in with an account that is older than the backup.

## 8. When something is wrong

`docker compose -f deploy/compose.yaml logs --tail 50 game` (or `caddy`) says what happened.

| What you see | What to do |
|---|---|
| Every page says 502, and both containers are up | Caddy restarted alone and lost the game (issue 188). `docker compose -f deploy/compose.yaml restart` |
| A certificate warning | The address does not point at this server yet, or port 80 or 443 is closed. Look at Caddy's log |
| The game restarts again and again | Its log has a code, which `npx flagstone docs errors <code>` explains. Go back (section 6) |
| "The road is full" | 100 roads are open (R30). It passes as runs end |
| Players cannot make an account | More than 10 in an hour from one connection. Wait, or use another |
| Somebody cannot log in with the right password | Five wrong tries lock an account for up to 5 minutes |
| One player is slower than their crew | They are far from the server: from a round trip of 150 ms, holding a key walks slower (issue 190). Clicking a tile further on walks at full speed |
| Players stand still or jump for everybody | `docker stats`: more than one core busy all the time means too small a server |
| The game crashed | It starts again by itself. Up to 10 seconds are lost, and the runs on the road |

`docker compose -f deploy/compose.yaml down` closes the game and keeps the data. **Never add `-v`:** that
deletes every account.

## What was rehearsed

On 2026-12-31, with these files and commands on one machine, engine 1.4.0, and `localhost` as the
address, so with Caddy's own certificate and not a public one.

| Step | Result |
|---|---|
| First start from a fresh clone | Healthy; `http` goes to `https`; port 3000 closed; admin commands refused from outside |
| A new player with a password, in a real browser over `https` | In the yard |
| 100 players register at one moment, then log in, with passwords | All 100 within 0.9 s each time; the server's slowest answer meanwhile took 86 ms |
| Backup while the game runs | Good, and used for the restore |
| The game is killed | Back by itself, with every account |
| Restore right after a kill | The backup's accounts, without the later one; login works |
| Restore with a mistyped name | Nothing deleted |
| Update with a player inside | Away for 1.5 s; same place after loading the page and pressing Play |
| An update that does not build | The old game stays up |
| Docker stopped and started, as when the machine restarts | Both back by themselves |
| Caddy killed alone | **The game cannot be reached until both are restarted** (issue 188) |
| 20 players in four crews play Election Night, each message 50 ms late each way | All four coaches at the quay |
| The same, 100 ms late each way, as from another continent | All four coaches stopped at Gallows Corner. The bots are partly to blame: each waits for an answer after every tile, and stops for good at its first missed job. What people would manage is not known |
| A real browser on the road, with a round trip of 0 to 200 ms | Holding a key: full speed up to 100 ms, 200 ms a tile at 150 and 251 at 200, where it should be 150. Clicking: full speed always |

**Not rehearsed:** a public address and certificate, the cron lines at their hour, real people on real networks,
and going back over an engine upgrade.
