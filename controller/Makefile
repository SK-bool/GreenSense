CC ?= cc
CFLAGS ?= -O2
CFLAGS += -std=gnu11 -Wall -Wextra
MARIADB_CFLAGS = $(shell mariadb_config --include)
LDLIBS += -lmosquitto -lmariadb -lm

greensense-controller: main.c regulator.c regulator.h
	$(CC) $(CFLAGS) $(MARIADB_CFLAGS) $(LDFLAGS) main.c regulator.c -o $@ $(LDLIBS)

test: tests/test_regulator.c regulator.c regulator.h
	$(CC) $(CFLAGS) -I. tests/test_regulator.c regulator.c -o test_regulator -lm
	./test_regulator

deps:
	sudo apt-get install -y build-essential libmosquitto-dev libmariadb-dev

# Een bestaand /etc/greensense.env met jouw wachtwoord blijft staan.
install: greensense-controller
	install -D -m 755 greensense-controller $(DESTDIR)/usr/local/bin/greensense-controller
	install -D -m 644 greensense-controller.service $(DESTDIR)/etc/systemd/system/greensense-controller.service
	test -e $(DESTDIR)/etc/greensense.env || install -m 600 .env.example $(DESTDIR)/etc/greensense.env
	test -n "$(DESTDIR)" || systemctl daemon-reload

clean:
	rm -f greensense-controller test_regulator

.PHONY: test deps install clean
