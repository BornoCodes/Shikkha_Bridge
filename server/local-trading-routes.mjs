import crypto from "node:crypto";

function ensureTradingState(db) {
  if (!db.trading) {
    const now = new Date();
    const tomorrow = new Date(Date.now() + 86400_000).toISOString();
    const inTwoDays = new Date(Date.now() + 172800_000).toISOString();
    db.trading = {
      rules: {
        commissionBps: 500,
        threshold: 10,
        collectionHours: 72,
        submissionHours: 48,
        increment: 100,
        minTopUp: 5000,
        minWithdrawal: 10000,
        reviewHours: 48,
        joinersOnly: false,
        useAverageBudget: false,
      },
      wallets: {
        "acc-student-1": {
          available: 150000, // ৳1,500.00 sandbox balance
          held: 0,
          escrow: 0,
          pendingWithdrawal: 0,
          methodLabel: null,
          movements: [],
        },
        "acc-teacher-1": {
          available: 50000,
          held: 0,
          escrow: 0,
          pendingWithdrawal: 0,
          methodLabel: null,
          movements: [],
        },
      },
      listings: [
        {
          id: "trade-listing-1",
          requestId: null,
          sellerId: "acc-teacher-1",
          seller: "Tanvir Rahman",
          title: "HSC Physics — Motion & Vectors Handcrafted Notes",
          course: "Physics",
          topic: "Kinematics & Vectors",
          description:
            "Complete board-exam formulas, vector addition proofs, and 15 solved numericals.",
          base: 15000,
          price: 18000,
          minimum: 19000,
          reserve: null,
          buyNow: 35000,
          increment: 1000,
          bidCount: 1,
          thumbnail: null,
          preview: null,
          pdf: "data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2c+PgplbmRvYmoKdHJhaWxlcgo8PC9Sb290IDEgMCBSPj4KJSVFT0Y=",
          filename: "physics-motion-notes.pdf",
          sellerRating: 4.9,
          verified: true,
          ends: tomorrow,
          status: "live",
          approved: true,
          hidden: false,
          watchers: [],
          bids: [
            {
              amount: 18000,
              bidderId: "seed-student-2",
              bidder: "Nusrat Jahan",
              automatic: false,
              created: now.toISOString(),
            },
          ],
          reviews: [],
          reports: [],
        },
      ],
      requests: [
        {
          id: "trade-req-1",
          ownerId: "seed-student-1",
          course: "Mathematics",
          topic: "Linear Equations & Matrices",
          description:
            "Looking for concise solved examples with exam shortcuts and common pitfalls.",
          members: [
            { id: "s1", budget: 15000 },
            { id: "s2", budget: 20000 },
            { id: "s3", budget: 18000 },
          ],
          status: "collecting",
          threshold: 10,
          deadline: inTwoDays,
          important: false,
          claimedBy: null,
          listings: [],
          created: now.toISOString(),
        },
      ],
      purchases: [],
      orders: [],
      withdrawals: [],
      notices: [],
    };
  }
  return db.trading;
}

function getWallet(t, accountId) {
  if (!t.wallets[accountId]) {
    t.wallets[accountId] = {
      available: 100000, // ৳1,000.00 sandbox starting balance for new local accounts
      held: 0,
      escrow: 0,
      pendingWithdrawal: 0,
      methodLabel: null,
      movements: [],
    };
  }
  return t.wallets[accountId];
}

function pushNotice(t, accountId, target, message) {
  t.notices.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    accountId,
    target,
    read: false,
    message,
    created: new Date().toISOString(),
  });
}

function formatDemand(req, accountId) {
  const budgets = req.members.map((m) => m.budget).filter((b) => typeof b === "number" && b > 0);
  const average = budgets.length
    ? Math.round(budgets.reduce((s, b) => s + b, 0) / budgets.length)
    : null;
  return {
    id: req.id,
    course: req.course,
    topic: req.topic,
    description: req.description,
    count: req.members.length,
    average,
    status: req.status,
    threshold: req.threshold,
    deadline: req.deadline,
    important: Boolean(req.important),
    own: req.ownerId === accountId,
    joined: req.members.some((m) => m.id === accountId),
    claimed: req.claimedBy === accountId,
    listings: req.listings || [],
  };
}

function formatSale(item) {
  return {
    id: item.id,
    requestId: item.requestId || null,
    title: item.title,
    course: item.course,
    topic: item.topic,
    description: item.description,
    price: item.price,
    minimum: item.minimum,
    buyNow: item.buyNow ?? null,
    bidCount: item.bids.length,
    thumbnail: item.thumbnail || null,
    seller: item.seller,
    sellerRating: item.sellerRating ?? null,
    verified: Boolean(item.verified),
    ends: item.ends,
    status: item.status,
  };
}

export function handleTradingRoute({
  method,
  pathname,
  urlObj,
  body,
  req,
  res,
  db,
  saveDb,
  sendJson,
  getAuthAccount,
}) {
  if (!pathname.startsWith("/api/trading")) return false;
  const sub = pathname.slice("/api/trading".length);
  const t = ensureTradingState(db);
  const account = getAuthAccount(req);

  // Notices
  if (method === "GET" && sub === "/notices") {
    const items = t.notices
      .filter((n) => n.accountId === account.id)
      .slice(0, 30)
      .map(({ accountId: _a, ...rest }) => rest);
    sendJson(res, 200, items);
    return true;
  }
  if (method === "POST" && sub === "/notices/read") {
    for (const n of t.notices) {
      if (n.accountId === account.id) n.read = true;
    }
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Market list
  if (method === "GET" && sub === "/market") {
    const q = (urlObj.searchParams.get("q") || "").trim().toLowerCase();
    const course = (urlObj.searchParams.get("course") || "").trim().toLowerCase();
    const topic = (urlObj.searchParams.get("topic") || "").trim().toLowerCase();
    const watch = urlObj.searchParams.get("watch") === "true";
    const min = Number(urlObj.searchParams.get("min") || "0");
    const max = Number(urlObj.searchParams.get("max") || "0");
    const sort = urlObj.searchParams.get("sort") || "ending";

    let items = t.listings.filter((l) => !l.hidden && l.status === "live");
    if (watch) items = items.filter((l) => (l.watchers || []).includes(account.id));
    if (q) {
      items = items.filter((l) =>
        `${l.title} ${l.course} ${l.topic} ${l.description}`.toLowerCase().includes(q),
      );
    }
    if (course) items = items.filter((l) => l.course.toLowerCase().includes(course));
    if (topic) items = items.filter((l) => l.topic.toLowerCase().includes(topic));
    if (min > 0) items = items.filter((l) => l.price >= min);
    if (max > 0) items = items.filter((l) => l.price <= max);
    if (sort === "highest") items.sort((a, b) => b.price - a.price);
    else if (sort === "popular") items.sort((a, b) => b.bids.length - a.bids.length);
    else items.sort((a, b) => Date.parse(a.ends) - Date.parse(b.ends));

    sendJson(res, 200, items.map(formatSale));
    return true;
  }

  // Market detail
  if (method === "GET" && /^\/market\/[^/]+$/.test(sub)) {
    const id = sub.split("/")[2];
    const item = t.listings.find((l) => l.id === id && !l.hidden);
    if (!item) {
      sendJson(res, 404, { message: "Listing not found." });
      return true;
    }
    const topBid = item.bids[item.bids.length - 1];
    sendJson(res, 200, {
      ...formatSale(item),
      preview: item.preview || null,
      own: item.sellerId === account.id,
      watching: (item.watchers || []).includes(account.id),
      leading: topBid?.bidderId === account.id,
      canBidOnRequest: true,
      bids: item.bids
        .slice()
        .reverse()
        .map((b) => ({
          amount: b.amount,
          bidder: b.bidder,
          automatic: Boolean(b.automatic),
          created: b.created,
        })),
      reviews: item.reviews || [],
    });
    return true;
  }

  // Market watch / bid / buy / report
  if (method === "POST" && /^\/market\/[^/]+\/(watch|bid|buy|report)$/.test(sub)) {
    const [, , id, action] = sub.split("/");
    const item = t.listings.find((l) => l.id === id && !l.hidden);
    if (!item) {
      sendJson(res, 404, { message: "Listing not found." });
      return true;
    }
    if (action === "watch") {
      const set = new Set(item.watchers || []);
      if (body.enabled) set.add(account.id);
      else set.delete(account.id);
      item.watchers = [...set];
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
    if (action === "report") {
      item.reports = [
        ...(item.reports || []),
        { listing: item.id, account: account.id, reason: String(body.reason || "") },
      ];
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
    if (action === "bid") {
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount < item.minimum) {
        sendJson(res, 400, { message: `Bid must be at least ৳${(item.minimum / 100).toFixed(2)}.` });
        return true;
      }
      const wallet = getWallet(t, account.id);
      if (wallet.available < amount) {
        sendJson(res, 400, { message: "Insufficient wallet balance. Top up your Wallet first." });
        return true;
      }
      item.price = amount;
      item.minimum = amount + (item.increment || t.rules.increment || 100);
      item.bids.push({
        amount,
        bidderId: account.id,
        bidder: account.name,
        automatic: false,
        created: new Date().toISOString(),
      });
      pushNotice(t, item.sellerId, "my-sales", `New bid on "${item.title}" by ${account.name}.`);
      saveDb();
      sendJson(res, 200, { leading: true, price: item.price });
      return true;
    }
    if (action === "buy") {
      const price = item.buyNow || item.price;
      const wallet = getWallet(t, account.id);
      if (wallet.available < price) {
        sendJson(res, 400, { message: "Insufficient wallet balance. Top up your Wallet first." });
        return true;
      }
      wallet.available -= price;
      wallet.escrow += price;
      wallet.movements.unshift({
        id: crypto.randomUUID(),
        kind: `Purchased ${item.title}`,
        amount: -price,
        created: new Date().toISOString(),
        reference: item.id,
      });
      const commission = Math.round((price * t.rules.commissionBps) / 10000);
      item.status = "sold";
      t.purchases.unshift({
        listing: item.id,
        buyerId: account.id,
        sellerId: item.sellerId,
        kind: "notes",
        amount: price,
        commission,
        refunded: 0,
        status: "escrow",
        releaseAt: new Date(Date.now() + t.rules.reviewHours * 3600_000).toISOString(),
        dispute: null,
        rating: null,
        review: null,
        created: new Date().toISOString(),
        item: { title: item.title, course: item.course, topic: item.topic },
      });
      pushNotice(t, account.id, "purchases", `You purchased "${item.title}".`);
      pushNotice(t, item.sellerId, "my-sales", `"${item.title}" was purchased!`);
      saveDb();
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // My Sales
  if (method === "GET" && sub === "/sales") {
    const listings = t.listings
      .filter((l) => l.sellerId === account.id)
      .map((l) => ({
        id: l.id,
        seller: l.seller,
        title: l.title,
        course: l.course,
        topic: l.topic,
        description: l.description,
        status: l.status,
        bidCount: l.bids.length,
        approved: l.approved,
        hidden: l.hidden,
        requestId: l.requestId || null,
      }));
    const orders = t.purchases.filter((p) => p.sellerId === account.id);
    const wallet = getWallet(t, account.id);
    const salesTotal = orders
      .filter((o) => o.status === "released")
      .reduce((s, o) => s + o.amount, 0);
    const commissionTotal = orders
      .filter((o) => o.status === "released")
      .reduce((s, o) => s + o.commission, 0);
    const escrowTotal = orders
      .filter((o) => o.status === "escrow")
      .reduce((s, o) => s + o.amount, 0);
    sendJson(res, 200, {
      listings,
      orders,
      totals: {
        sales: salesTotal,
        commission: commissionTotal,
        escrow: escrowTotal,
        available: wallet.available,
      },
    });
    return true;
  }

  if (method === "POST" && sub === "/sales") {
    const title = String(body.title || "").trim().slice(0, 120);
    const course = String(body.course || "").trim().slice(0, 60);
    const topic = String(body.topic || "").trim().slice(0, 90);
    const description = String(body.description || "").trim().slice(0, 3000);
    const base = Math.max(100, Number(body.base) || 5000);
    const increment = Math.max(100, Number(body.increment) || 100);
    const duration = Math.max(1, Number(body.duration) || 24);
    if (!title || !course || !topic || !description) {
      sendJson(res, 400, { message: "Fill in title, course, topic, and description." });
      return true;
    }
    const isDraft = Boolean(body.draft);
    const listing = {
      id: crypto.randomUUID(),
      requestId: body.requestId || null,
      sellerId: account.id,
      seller: account.name,
      title,
      course,
      topic,
      description,
      base,
      price: base,
      minimum: base + increment,
      reserve: body.reserve ? Number(body.reserve) : null,
      buyNow: body.buyNow ? Number(body.buyNow) : null,
      increment,
      bidCount: 0,
      thumbnail: body.thumbnail || null,
      preview: body.preview || null,
      pdf: body.pdf || "",
      filename: String(body.filename || "notes.pdf"),
      sellerRating: null,
      verified: account.role === "teacher",
      ends: new Date(Date.now() + duration * 3600_000).toISOString(),
      // In local sandbox mode, submitted listings go live right away so you can immediately see & test them in Notes Auctions!
      status: isDraft ? "draft" : "live",
      approved: !isDraft,
      hidden: false,
      watchers: [],
      bids: [],
      reviews: [],
      reports: [],
    };
    t.listings.unshift(listing);
    if (listing.requestId) {
      const reqItem = t.requests.find((r) => r.id === listing.requestId);
      if (reqItem) {
        reqItem.listings = [...(reqItem.listings || []), { id: listing.id, title: listing.title }];
        if (!isDraft) reqItem.status = "bidding";
      }
    }
    saveDb();
    sendJson(res, 200, { id: listing.id, status: listing.status });
    return true;
  }

  if (method === "POST" && /^\/sales\/[^/]+\/(submit|cancel|relist)$/.test(sub)) {
    const [, , id, action] = sub.split("/");
    const item = t.listings.find((l) => l.id === id && l.sellerId === account.id);
    if (!item) {
      sendJson(res, 404, { message: "Listing not found." });
      return true;
    }
    if (action === "submit" || action === "relist") {
      item.status = "live";
      item.approved = true;
    } else if (action === "cancel") {
      item.status = "cancelled";
      item.hidden = true;
    }
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Requests (Demand rounds)
  if (method === "GET" && sub === "/requests") {
    const view = urlObj.searchParams.get("view") || "all";
    let items = t.requests.filter((r) => r.status !== "removed");
    if (view === "mine") {
      items = items.filter(
        (r) => r.ownerId === account.id || r.members.some((m) => m.id === account.id) || r.claimedBy === account.id,
      );
    } else if (view === "board") {
      items = items.filter((r) => ["collecting", "threshold"].includes(r.status));
    }
    sendJson(res, 200, items.map((r) => formatDemand(r, account.id)));
    return true;
  }

  if (method === "POST" && sub === "/requests") {
    const course = String(body.course || "").trim().slice(0, 60);
    const topic = String(body.topic || "").trim().slice(0, 90);
    const description = String(body.description || "").trim().slice(0, 2500);
    if (!course || !topic || !description) {
      sendJson(res, 400, { message: "Enter course, topic, and description." });
      return true;
    }
    if (!body.confirmDifferent) {
      const similar = t.requests
        .filter(
          (r) =>
            r.status === "collecting" &&
            r.course.toLowerCase() === course.toLowerCase() &&
            r.topic.toLowerCase().includes(topic.toLowerCase().slice(0, 8)),
        )
        .map((r) => ({ id: r.id, course: r.course, topic: r.topic }));
      if (similar.length) {
        sendJson(res, 200, { similar });
        return true;
      }
    }
    const reqItem = {
      id: crypto.randomUUID(),
      ownerId: account.id,
      course,
      topic,
      description,
      members: [{ id: account.id, budget: body.budget ? Number(body.budget) : null }],
      status: "collecting",
      threshold: t.rules.threshold || 10,
      deadline: new Date(Date.now() + (t.rules.collectionHours || 72) * 3600_000).toISOString(),
      important: false,
      claimedBy: null,
      listings: [],
      created: new Date().toISOString(),
    };
    t.requests.unshift(reqItem);
    saveDb();
    sendJson(res, 200, { id: reqItem.id });
    return true;
  }

  if (method === "POST" && /^\/requests\/[^/]+\/(join|claim|renew)$/.test(sub)) {
    const [, , id, action] = sub.split("/");
    const reqItem = t.requests.find((r) => r.id === id);
    if (!reqItem) {
      sendJson(res, 404, { message: "Request not found." });
      return true;
    }
    if (action === "join") {
      if (!reqItem.members.some((m) => m.id === account.id)) {
        reqItem.members.push({ id: account.id, budget: body.budget ? Number(body.budget) : null });
      }
      if (reqItem.members.length >= reqItem.threshold && reqItem.status === "collecting") {
        reqItem.status = "threshold";
      }
    } else if (action === "claim") {
      reqItem.claimedBy = account.id;
    } else if (action === "renew") {
      reqItem.status = "collecting";
      reqItem.deadline = new Date(Date.now() + 72 * 3600_000).toISOString();
    }
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Purchases
  if (method === "GET" && sub === "/purchases") {
    const list = t.purchases.filter((p) => p.buyerId === account.id);
    sendJson(res, 200, list);
    return true;
  }

  if (method === "GET" && /^\/purchases\/[^/]+\/file$/.test(sub)) {
    const listingId = sub.split("/")[2];
    const purchase = t.purchases.find(
      (p) => p.listing === listingId && p.buyerId === account.id && p.status !== "refunded",
    );
    const listing = t.listings.find((l) => l.id === listingId);
    if (!purchase || !listing) {
      sendJson(res, 403, { message: "Purchase not found." });
      return true;
    }
    sendJson(res, 200, { file: listing.pdf, filename: listing.filename || "notes.pdf" });
    return true;
  }

  if (method === "POST" && /^\/purchases\/[^/]+\/(accept|dispute|review)$/.test(sub)) {
    const [, , listingId, action] = sub.split("/");
    const purchase = t.purchases.find((p) => p.listing === listingId && p.buyerId === account.id);
    if (!purchase) {
      sendJson(res, 404, { message: "Purchase not found." });
      return true;
    }
    if (action === "accept" && purchase.status === "escrow") {
      purchase.status = "released";
      const buyerWallet = getWallet(t, purchase.buyerId);
      buyerWallet.escrow = Math.max(0, buyerWallet.escrow - purchase.amount);
      const sellerWallet = getWallet(t, purchase.sellerId);
      const net = purchase.amount - purchase.commission;
      sellerWallet.available += net;
      sellerWallet.movements.unshift({
        id: crypto.randomUUID(),
        kind: "Notes sale released",
        amount: net,
        created: new Date().toISOString(),
        reference: listingId,
      });
    } else if (action === "dispute") {
      purchase.status = "disputed";
      purchase.dispute = String(body.reason || "").slice(0, 1500);
    } else if (action === "review") {
      purchase.rating = Math.max(1, Math.min(5, Number(body.rating) || 5));
      purchase.review = String(body.review || "").slice(0, 1200);
      const listing = t.listings.find((l) => l.id === listingId);
      if (listing) {
        listing.reviews.push({
          rating: purchase.rating,
          review: purchase.review,
          created: new Date().toISOString(),
        });
      }
    }
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Wallet
  if (method === "GET" && sub === "/wallet") {
    const wallet = getWallet(t, account.id);
    const sellerOrders = t.purchases.filter((p) => p.sellerId === account.id);
    sendJson(res, 200, {
      sandbox: true,
      available: wallet.available,
      held: wallet.held,
      escrow: wallet.escrow,
      pendingWithdrawal: wallet.pendingWithdrawal,
      minTopUp: t.rules.minTopUp,
      minWithdrawal: t.rules.minWithdrawal,
      methodLabel: wallet.methodLabel,
      earnings: {
        sales: sellerOrders.filter((o) => o.status === "released").reduce((s, o) => s + o.amount, 0),
        commission: sellerOrders.filter((o) => o.status === "released").reduce((s, o) => s + o.commission, 0),
        pending: sellerOrders.filter((o) => o.status === "escrow").reduce((s, o) => s + o.amount, 0),
      },
      consultations: [],
      orders: t.orders.filter((o) => o.accountId === account.id),
      withdrawals: t.withdrawals.filter((w) => w.accountId === account.id),
      movements: wallet.movements,
    });
    return true;
  }

  if (method === "POST" && sub === "/wallet/orders") {
    let amount = Number(body.amount) || 0;
    const listingId = body.listing || null;
    if (listingId) {
      const item = t.listings.find((l) => l.id === listingId);
      if (!item) {
        sendJson(res, 404, { message: "Listing not found." });
        return true;
      }
      amount = item.buyNow || item.price;
    }
    if (amount < 100) {
      sendJson(res, 400, { message: "Enter a valid amount." });
      return true;
    }
    const order = {
      id: crypto.randomUUID(),
      accountId: account.id,
      payer: account.name,
      account: account.id,
      listing: listingId,
      consultation: body.consultation || null,
      amount,
      gateway: "sandbox",
      status: "pending",
      created: new Date().toISOString(),
      expires: new Date(Date.now() + 30 * 60_000).toISOString(),
      checkoutUrl: null,
      providerTransaction: null,
      transaction: null,
      gatewayIssue: null,
    };
    t.orders.unshift(order);
    saveDb();
    sendJson(res, 200, order);
    return true;
  }

  if (method === "POST" && /^\/wallet\/orders\/[^/]+\/demo\/(confirm|cancel|fail)$/.test(sub)) {
    const [, , , orderId, , outcome] = sub.split("/");
    const order = t.orders.find((o) => o.id === orderId && o.accountId === account.id);
    if (!order) {
      sendJson(res, 404, { message: "Order not found." });
      return true;
    }
    if (order.status !== "pending") {
      sendJson(res, 200, { ok: true });
      return true;
    }
    if (outcome === "confirm") {
      order.status = "successful";
      order.providerTransaction = `SBX-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      order.transaction = order.providerTransaction;
      const wallet = getWallet(t, account.id);
      if (order.listing) {
        const item = t.listings.find((l) => l.id === order.listing);
        if (item) {
          item.status = "sold";
          t.purchases.unshift({
            listing: item.id,
            buyerId: account.id,
            sellerId: item.sellerId,
            kind: "notes",
            amount: order.amount,
            commission: Math.round((order.amount * t.rules.commissionBps) / 10000),
            refunded: 0,
            status: "escrow",
            releaseAt: new Date(Date.now() + t.rules.reviewHours * 3600_000).toISOString(),
            dispute: null,
            rating: null,
            review: null,
            created: new Date().toISOString(),
            item: { title: item.title, course: item.course, topic: item.topic },
          });
        }
      } else {
        wallet.available += order.amount;
        wallet.movements.unshift({
          id: crypto.randomUUID(),
          kind: "Wallet top-up (Sandbox)",
          amount: order.amount,
          created: new Date().toISOString(),
          reference: order.providerTransaction,
        });
      }
    } else if (outcome === "cancel") {
      order.status = "cancelled";
    } else {
      order.status = "failed";
    }
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === "POST" && sub === "/wallet/method") {
    const wallet = getWallet(t, account.id);
    const channel = String(body.channel || "bKash");
    const dest = String(body.destination || "");
    wallet.methodLabel = `${channel} ••••${dest.slice(-4)}`;
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === "POST" && sub === "/wallet/withdrawals") {
    const wallet = getWallet(t, account.id);
    const amount = Number(body.amount) || 0;
    if (!wallet.methodLabel) {
      sendJson(res, 400, { message: "Save a payout method first." });
      return true;
    }
    if (amount < t.rules.minWithdrawal || amount > wallet.available) {
      sendJson(res, 400, { message: "Invalid withdrawal amount." });
      return true;
    }
    wallet.available -= amount;
    wallet.pendingWithdrawal += amount;
    t.withdrawals.unshift({
      id: crypto.randomUUID(),
      accountId: account.id,
      account: account.id,
      amount,
      status: "requested",
      methodLabel: wallet.methodLabel,
      created: new Date().toISOString(),
      reference: null,
    });
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  // Request Moderation & Admin Moderation
  if (method === "GET" && sub === "/request-moderation") {
    const reqs = t.requests.map((r) => formatDemand(r, account.id));
    sendJson(res, 200, {
      requests: reqs,
      rules: t.rules,
      analytics: {
        count: reqs.length,
        fulfilled: reqs.filter((r) => r.status === "fulfilled" || r.status === "bidding").length,
        averageMinutes: null,
        popular: reqs.slice(0, 5).map((r) => ({
          course: r.course,
          topic: r.topic,
          members: r.count,
        })),
      },
    });
    return true;
  }

  if (method === "GET" && sub === "/admin") {
    sendJson(res, 200, {
      sandbox: true,
      rules: t.rules,
      listings: t.listings.map((l) => ({
        id: l.id,
        seller: l.seller,
        title: l.title,
        course: l.course,
        topic: l.topic,
        description: l.description,
        status: l.status,
        bidCount: l.bids.length,
        approved: l.approved,
        hidden: l.hidden,
        requestId: l.requestId || null,
      })),
      withdrawals: t.withdrawals,
      reports: t.listings.flatMap((l) => l.reports || []),
      disputes: t.purchases.filter((p) => p.status === "disputed"),
      orders: t.orders,
      revenue: {
        volume: t.purchases.reduce((s, p) => s + p.amount, 0),
        commission: t.purchases.reduce((s, p) => s + p.commission, 0),
        refunds: t.purchases.reduce((s, p) => s + p.refunded, 0),
        pending: t.withdrawals
          .filter((w) => w.status === "requested" || w.status === "approved")
          .reduce((s, w) => s + w.amount, 0),
      },
    });
    return true;
  }

  if (method === "GET" && /^\/admin\/listings\/[^/]+\/file$/.test(sub)) {
    const id = sub.split("/")[3];
    const item = t.listings.find((l) => l.id === id);
    if (!item) {
      sendJson(res, 404, { message: "Listing not found." });
      return true;
    }
    sendJson(res, 200, { file: item.pdf, filename: item.filename || "notes.pdf" });
    return true;
  }

  if (method === "POST" && sub === "/admin/rules") {
    Object.assign(t.rules, body);
    saveDb();
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === "POST" && /^\/admin\/listings\/[^/]+\/(approve|remove|dismiss-reports)$/.test(sub)) {
    const [, , , id, act] = sub.split("/");
    const item = t.listings.find((l) => l.id === id);
    if (item) {
      if (act === "approve") {
        item.approved = true;
        item.status = "live";
      } else if (act === "remove") {
        item.hidden = true;
      } else if (act === "dismiss-reports") {
        item.reports = [];
      }
      saveDb();
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === "POST" && /^\/admin\/requests\/[^/]+\/(important|remove|merge)$/.test(sub)) {
    const [, , , id, act] = sub.split("/");
    const reqItem = t.requests.find((r) => r.id === id);
    if (reqItem) {
      if (act === "important") reqItem.important = true;
      if (act === "remove") reqItem.status = "removed";
      if (act === "merge" && body.destination) {
        const dest = t.requests.find((r) => r.id === body.destination);
        if (dest) {
          for (const m of reqItem.members) {
            if (!dest.members.some((x) => x.id === m.id)) dest.members.push(m);
          }
          reqItem.status = "removed";
        }
      }
      saveDb();
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (method === "POST" && /^\/admin\/withdrawals\/[^/]+\/(approved|rejected|paid)$/.test(sub)) {
    const [, , , id, status] = sub.split("/");
    const w = t.withdrawals.find((x) => x.id === id);
    if (w) {
      const wallet = getWallet(t, w.accountId);
      if (status === "rejected" && w.status !== "rejected") {
        wallet.pendingWithdrawal = Math.max(0, wallet.pendingWithdrawal - w.amount);
        wallet.available += w.amount;
      } else if (status === "paid" && w.status !== "paid") {
        wallet.pendingWithdrawal = Math.max(0, wallet.pendingWithdrawal - w.amount);
        w.reference = String(body.reference || "PAID");
      }
      w.status = status;
      saveDb();
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  sendJson(res, 404, { message: `Endpoint not found: ${pathname}` });
  return true;
}
