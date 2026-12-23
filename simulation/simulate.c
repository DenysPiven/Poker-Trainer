// Learns 6-player no-limit hold'em by self-play (external-sampling Monte Carlo CFR), then measures the
// value of every starting hand against the learned players. 100 big blinds, no rake.
// Usage: simulate <seed> <learned|loose> <training deals> <deals per hand> <threads>
// Simplified game: no limping, raise to 3, re-raises to 10 and 24, then all-in; only one player can call a raise;
// after the flop bets are 2/3 of the pot with one raise per street, and hands are grouped by equity.
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static _Thread_local uint64_t state;
static uint32_t rnd(void) {  // splitmix64
  uint64_t z = (state += 0x9E3779B97F4A7C15ull);
  z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
  z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
  return (uint32_t)((z ^ (z >> 31)) >> 32);
}
static int below(int n) { return (int)(((uint64_t)rnd() * n) >> 32); }
static double unit(void) { return rnd() / 4294967296.0; }

// Cards are 0..51: rank = card / 4 (0 is a deuce, 12 is an ace), suit = card % 4.
static int straight(int mask) {
  int m = (mask << 1) | (mask >> 12 & 1);
  m &= m << 1; m &= m << 2; m &= m << 1;
  return m ? 32 - __builtin_clz(m) : 0;
}
static int top(int mask) { return 31 - __builtin_clz(mask); }
static int best(int mask, int n) {
  int out = 0;
  while (n-- && mask) { int r = top(mask); out |= 1 << r; mask ^= 1 << r; }
  return out;
}
static int evaluate(const int *cards) {  // 7 cards; a larger result is a better hand
  int suits[4] = {0}, count[13] = {0}, all = 0, pairs = 0, trips = 0;
  for (int i = 0; i < 7; i++) {
    suits[cards[i] & 3] |= 1 << (cards[i] >> 2);
    count[cards[i] >> 2]++;
    all |= 1 << (cards[i] >> 2);
  }
  int flush = 0;
  for (int s = 0; s < 4; s++) if (__builtin_popcount(suits[s]) >= 5) flush = suits[s];
  if (flush && straight(flush)) return 8 << 20 | straight(flush);
  for (int r = 0; r < 13; r++) {
    if (count[r] == 4) return 7 << 20 | r << 4 | top(all & ~(1 << r));
    if (count[r] == 3) trips |= 1 << r;
    if (count[r] == 2) pairs |= 1 << r;
  }
  if (trips) {
    int t = top(trips), rest = (trips & ~(1 << t)) | pairs;
    if (rest) return 6 << 20 | t << 4 | top(rest);
  }
  if (flush) return 5 << 20 | best(flush, 5);
  if (straight(all)) return 4 << 20 | straight(all);
  if (trips) return 3 << 20 | top(trips) << 13 | best(all & ~trips, 2);
  if (pairs) {
    int a = top(pairs), rest = pairs & ~(1 << a);
    if (rest) {
      int b = top(rest);
      return 2 << 20 | a << 8 | b << 4 | top(all & ~(1 << a) & ~(1 << b));
    }
    return 1 << 20 | a << 13 | best(all & ~pairs, 3);
  }
  return best(all, 5);
}

static int cell(int a, int b) {  // index in the 13 x 13 chart, suited hands above the diagonal
  int hi = 12 - (a >> 2), lo = 12 - (b >> 2);
  if (hi > lo) { int t = hi; hi = lo; lo = t; }
  return (a & 3) == (b & 3) ? hi * 13 + lo : lo * 13 + hi;
}

typedef struct { int deck[52]; int used; } Deck;
static void remove_card(Deck *d, int card) {
  for (int i = d->used; i < 52; i++) if (d->deck[i] == card) {
    d->deck[i] = d->deck[d->used]; d->deck[d->used++] = card; return;
  }
}
static int draw(Deck *d) {
  int i = d->used + below(52 - d->used), card = d->deck[i];
  d->deck[i] = d->deck[d->used]; d->deck[d->used++] = card;
  return card;
}
static void fresh(Deck *d) { d->used = 0; for (int i = 0; i < 52; i++) d->deck[i] = i; }

static double percentile[169];  // 0 is the best hand, 1 the worst

static void fix_class(Deck *d, int *hole, int target) {  // random suits for a cell of the chart
  int row = target / 13, col = target % 13, s = below(4), t = (s + 1 + below(3)) & 3;
  if (col > row) t = s;
  hole[0] = (12 - row) * 4 + s; hole[1] = (12 - col) * 4 + t;
  remove_card(d, hole[0]); remove_card(d, hole[1]);
}

// Share of the pot against one random hand, given the visible cards.
static double equity(const int *hole, const int *board, int shown, int samples) {
  Deck d; fresh(&d);
  int mine[7] = {hole[0], hole[1]}, theirs[7];
  remove_card(&d, hole[0]); remove_card(&d, hole[1]);
  for (int i = 0; i < shown; i++) { remove_card(&d, board[i]); mine[2 + i] = theirs[2 + i] = board[i]; }
  int base = d.used, fixed = shown == 5 ? evaluate(mine) : 0;
  double won = 0;
  for (int s = 0; s < samples; s++) {
    d.used = base;
    theirs[0] = draw(&d); theirs[1] = draw(&d);
    for (int i = shown; i < 5; i++) mine[2 + i] = theirs[2 + i] = draw(&d);
    int a = shown == 5 ? fixed : evaluate(mine), b = evaluate(theirs);
    won += a > b ? 1 : a == b ? .5 : 0;
  }
  return won / samples;
}

enum { UTG, MP, CO, BTN, SB, BB, SEATS };
enum { OPEN, FACING_OPEN, FACING_3BET, FACING_4BET, FACING_ALLIN, POSTFLOP, WON, SHOWDOWN };
enum { BUCKETS = 24, HISTORIES = 31, NODES = 6, PRE = 5 * 36 * 169, POST = 36 * 3 * HISTORIES * NODES * BUCKETS };

typedef struct { int hands[SEATS][2], board[5]; signed char bucket[SEATS][3]; } Deal;
typedef struct {
  int stage, seat, opener, other, street, node, line[2], type, winner;
  double paid[SEATS];
} State;

static float regret[PRE + POST][3], average[PRE + POST][3];
static int loose;

static void shuffle(Deal *d, int hero, int target) {
  Deck deck; fresh(&deck);
  if (hero >= 0) fix_class(&deck, d->hands[hero], target);
  for (int i = 0; i < SEATS; i++) if (i != hero) { d->hands[i][0] = draw(&deck); d->hands[i][1] = draw(&deck); }
  for (int i = 0; i < 5; i++) d->board[i] = draw(&deck);
  memset(d->bucket, -1, sizeof d->bucket);
}
static State start(void) {
  State s = {0};
  s.other = -1; s.paid[SB] = .5; s.paid[BB] = 1;
  return s;
}

static int order(int seat) { return (seat + 2) % SEATS; }  // who acts first after the flop
static int oop(const State *s) { return order(s->opener) < order(s->other) ? s->opener : s->other; }
static int rival(const State *s, int seat) { return seat == s->opener ? s->other : s->opener; }

static int bucket(Deal *d, int seat, int street) {
  signed char *b = &d->bucket[seat][street];
  if (*b < 0) {
    int v = BUCKETS * pow(equity(d->hands[seat], d->board, 3 + street, 100), 1.5);
    *b = v < BUCKETS ? v : BUCKETS - 1;
  }
  return *b;
}
static int infoset(const State *s, Deal *d) {
  if (s->stage < POSTFLOP) {
    int t = s->stage == OPEN ? 0 : s->stage == FACING_OPEN ? s->seat : s->other;
    int o = s->stage == OPEN ? s->seat : s->opener;
    return ((s->stage * 6 + o) * 6 + t) * 169 + cell(d->hands[s->seat][0], d->hands[s->seat][1]);
  }
  int history = s->street == 0 ? 0 : s->street == 1 ? 1 + s->line[0] : 6 + s->line[0] * 5 + s->line[1];
  int spot = (s->opener * 6 + s->other) * 3 + s->type;
  return PRE + ((spot * HISTORIES + history) * NODES + s->node) * BUCKETS + bucket(d, s->seat, s->street);
}
static int actions(const State *s) {
  if (s->stage == OPEN || s->stage == FACING_ALLIN) return 2;
  if (s->stage < POSTFLOP) return 3;
  return (s->node == 2 || s->node == 3) && s->paid[rival(s, s->seat)] < 100 ? 3 : 2;
}
static void next_street(State *s, int line) {
  if (s->street == 2 || s->paid[s->opener] >= 100) { s->stage = SHOWDOWN; return; }
  if (s->street >= 0) s->line[s->street] = line;
  s->street++; s->node = 0; s->seat = oop(s);
}
static void flop(State *s, int type) { s->stage = POSTFLOP; s->type = type; s->street = -1; next_street(s, 0); }
static void fold(State *s) { s->stage = WON; s->winner = rival(s, s->seat); }

static State apply(State s, int a) {  // 0 is fold (or check), the last action is the most aggressive
  int me = s.seat;
  switch (s.stage) {
    case OPEN:
      if (a) { s.opener = me; s.paid[me] = 3; s.stage = FACING_OPEN; }
      if (++s.seat == BB && !a) { s.stage = WON; s.winner = BB; }
      return s;
    case FACING_OPEN:
      if (a) s.other = me;
      if (a == 1) { s.paid[me] = 3; flop(&s, 0); }
      else if (a == 2) { s.paid[me] = 10; s.stage = FACING_3BET; s.seat = s.opener; }
      else if (++s.seat == SEATS) { s.stage = WON; s.winner = s.opener; }
      return s;
    case FACING_3BET:
      if (!a) fold(&s);
      else if (a == 1) { s.paid[me] = 10; flop(&s, 1); }
      else { s.paid[me] = 24; s.stage = FACING_4BET; s.seat = s.other; }
      return s;
    case FACING_4BET:
      if (!a) fold(&s);
      else if (a == 1) { s.paid[me] = 24; flop(&s, 2); }
      else { s.paid[me] = 100; s.stage = FACING_ALLIN; s.seat = s.opener; }
      return s;
    case FACING_ALLIN:
      if (!a) fold(&s); else { s.paid[me] = 100; s.stage = SHOWDOWN; }
      return s;
  }
  int them = rival(&s, me), first = me == oop(&s);
  double pot = 0;
  for (int i = 0; i < SEATS; i++) pot += s.paid[i];
  if (s.node < 2) {
    if (a) { s.paid[me] = fmin(100, s.paid[me] + pot * 2 / 3); s.node = first ? 3 : 2; s.seat = them; }
    else if (first) { s.node = 1; s.seat = them; }
    else next_street(&s, 0);
  } else if (!a) fold(&s);
  else if (a == 1) { s.paid[me] = s.paid[them]; next_street(&s, (first ? 2 : 1) + (s.node > 3 ? 2 : 0)); }
  else {
    s.paid[me] = fmin(100, s.paid[them] + 2 * (s.paid[them] - s.paid[me]));
    s.node = first ? 5 : 4; s.seat = them;
  }
  return s;
}

static double payoff(const State *s, const Deal *d, int seat) {
  double pot = 0, share = seat == s->winner;
  for (int i = 0; i < SEATS; i++) pot += s->paid[i];
  if (s->stage == SHOWDOWN) {
    share = 0;
    if (seat == s->opener || seat == s->other) {
      int them = rival(s, seat), a[7], b[7];
      for (int i = 0; i < 7; i++) {
        a[i] = i < 2 ? d->hands[seat][i] : d->board[i - 2];
        b[i] = i < 2 ? d->hands[them][i] : d->board[i - 2];
      }
      int x = evaluate(a), y = evaluate(b);
      share = x > y ? 1 : x == y ? .5 : 0;
    }
  }
  return share * pot - s->paid[seat];
}

static void normalize(const float *from, int n, double *out) {
  double total = 0;
  for (int i = 0; i < n; i++) total += out[i] = from[i] > 0 ? from[i] : 0;
  for (int i = 0; i < n; i++) out[i] = total > 0 ? out[i] / total : 1.0 / n;
}
static int sample(const double *p, int n) {
  double u = unit();
  for (int i = 0; i < n - 1; i++) if ((u -= p[i]) < 0) return i;
  return n - 1;
}
// Friends who call too much: any pair, 45% of hands (60% on the big blind), and re-raise only AA and KK.
static int forced(const State *s, const Deal *d) {
  if (!loose || s->stage != FACING_OPEN) return -1;
  int c = cell(d->hands[s->seat][0], d->hands[s->seat][1]);
  return c == 0 || c == 14 ? 2 : c % 14 == 0 || percentile[c] < (s->seat == BB ? .60 : .45);
}

static double train(State s, Deal *d, int learner, double weight) {
  if (s.stage >= WON) return payoff(&s, d, learner);
  int move = forced(&s, d);
  if (move >= 0) return train(apply(s, move), d, learner, weight);
  int id = infoset(&s, d), n = actions(&s);
  double p[3];
  normalize(regret[id], n, p);
  if (s.seat != learner) {
    for (int a = 0; a < n; a++) average[id][a] += weight * p[a];
    return train(apply(s, sample(p, n)), d, learner, weight);
  }
  double value[3], mean = 0;
  for (int a = 0; a < n; a++) mean += p[a] * (value[a] = train(apply(s, a), d, learner, weight));
  for (int a = 0; a < n; a++) regret[id][a] += weight * (value[a] - mean);
  return mean;
}
static double play(State s, Deal *d, int hero) {
  while (s.stage < WON) {
    int move = forced(&s, d);
    if (move < 0) {
      double p[3]; int n = actions(&s);
      normalize(average[infoset(&s, d)], n, p);
      move = sample(p, n);
    }
    s = apply(s, move);
  }
  return payoff(&s, d, hero);
}

static long training, per_hand;
static int threads;
static uint64_t seed;
enum { SPOTS = 4 };  // early raise, dealer raise, dealer call against a raise, dealer re-raise
static double sums[SPOTS][169][2];
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

static void *train_worker(void *arg) {
  state = (seed * 1000 + (uintptr_t)arg) * 1000003;
  for (long i = 0, n = training / threads; i < n; i++) {
    Deal d; shuffle(&d, -1, 0);
    train(start(), &d, i % SEATS, (i + 1.0) / n);
  }
  return 0;
}
static void *measure_worker(void *arg) {
  state = (seed * 1000 + 500 + (uintptr_t)arg) * 1000003;
  for (int spot = 0; spot < SPOTS; spot++) for (int c = 0; c < 169; c++) {
    double total = 0, squares = 0;
    for (long i = 0; i < per_hand / threads; i++) {
      Deal d; State s;
      int hero = spot ? BTN : UTG, wanted = spot > 1 ? FACING_OPEN : OPEN;
      do {  // earlier players act by themselves until the wanted situation comes up
        shuffle(&d, hero, c); s = start();
        while (s.seat != hero && s.stage <= FACING_OPEN) {
          double p[3]; int n = actions(&s);
          normalize(average[infoset(&s, &d)], n, p);
          s = apply(s, s.stage == OPEN ? sample(p, n) : 0);
        }
      } while (s.stage != wanted);
      double v = play(apply(s, spot == 3 ? 2 : 1), &d, hero);
      total += v; squares += v * v;
    }
    pthread_mutex_lock(&lock);
    sums[spot][c][0] += total; sums[spot][c][1] += squares;
    pthread_mutex_unlock(&lock);
  }
  return 0;
}
static void run(void *(*worker)(void *)) {
  pthread_t pool[64];
  for (long i = 0; i < threads; i++) pthread_create(&pool[i], 0, worker, (void *)i);
  for (int i = 0; i < threads; i++) pthread_join(pool[i], 0);
}

static void rank_hands(void) {  // equity against a random hand plus a bonus for suited and connected cards
  double score[169];
  state = 7;
  for (int c = 0; c < 169; c++) {
    Deck deck; fresh(&deck);
    int hole[2], none[5], gap = abs(c / 13 - c % 13);
    fix_class(&deck, hole, c);
    score[c] = equity(hole, none, 0, 20000) + (c % 13 > c / 13 ? .03 : 0) + (gap && gap < 4 ? .02 : 0);
  }
  for (int c = 0; c < 169; c++) {
    double better = 0;
    for (int o = 0; o < 169; o++) if (score[o] > score[c]) better += o % 14 == 0 ? 6 : o % 13 > o / 13 ? 4 : 12;
    percentile[c] = better / 1326;
  }
}

static void check(void) {
  int categories[9] = {0}, n = 3000000;
  for (int i = 0; i < n; i++) {
    Deck d; fresh(&d);
    int c[7]; for (int j = 0; j < 7; j++) c[j] = draw(&d);
    categories[evaluate(c) >> 20]++;
  }
  static const double EXACT[9] = {17.4119, 43.8225, 23.4955, 4.8299, 4.6194, 3.0255, 2.5961, .1681, .0311};
  for (int i = 0; i < 9; i++) printf("category %d: %.3f%% (exact %.3f%%)\n", i, 100.0 * categories[i] / n, EXACT[i]);
  int none[5];
  int aces[2] = {48, 49}, low[2] = {0, 21};
  printf("AA vs random: %.2f%% (exact 85.20%%)\n", 100 * equity(aces, none, 0, 1000000));
  printf("72o vs random: %.2f%% (exact 34.58%%)\n", 100 * equity(low, none, 0, 1000000));
}

int main(int argc, char **argv) {
  if (argc > 1 && !strcmp(argv[1], "check")) { state = 1; check(); return 0; }
  if (argc < 6) return 1;
  seed = strtoull(argv[1], 0, 10);
  loose = !strcmp(argv[2], "loose");
  training = atol(argv[3]); per_hand = atol(argv[4]); threads = atoi(argv[5]);
  if (threads < 1 || threads > 64) return 1;
  rank_hands();
  run(train_worker);
  run(measure_worker);
  long n = per_hand / threads * threads;
  for (int spot = 0; spot < SPOTS; spot++)
    for (int c = 0; c < 169; c++) printf("%d %d %ld %.6f %.6f\n", spot, c, n, sums[spot][c][0], sums[spot][c][1]);
  double p[3];  // how often the learned players raise when everyone before them folded
  for (int seat = UTG; seat < BB; seat++) for (int c = 0; c < 169; c++) {
    normalize(average[seat * 6 * 169 + c], 2, p);
    printf("open %d %d %.3f\n", seat, c, p[1]);
  }
}
