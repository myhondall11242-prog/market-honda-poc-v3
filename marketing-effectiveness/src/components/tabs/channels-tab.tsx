"use client";

// Channel performance: paid digital, email, offline media and
// owned social — each kept as separate evidence, never blended.
import type { ChannelsResponse } from "@/lib/types";
import {
  BarList, DataTable, ErrorBox, Kpi, Loading, SectionHead, fmtInt, fmtPct, fmtUsd, useApiData,
} from "@/components/ui";

export function ChannelsTab(): React.ReactNode {
  const { data, error, loading } = useApiData<ChannelsResponse>("/api/channels");

  if (loading) return <Loading label="Loading channel performance" />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return <ErrorBox message="No data returned." />;

  const { digital, vendor, email, offline, directMail, social } = data;

  // Aggregate offline metrics per channel across months (separate measures, never combined).
  const offlineByChannel = new Map<string, { metrics: { metric: string; total: number; months: number }[] }>();
  for (const row of offline) {
    let entry = offlineByChannel.get(row.channel);
    if (!entry) {
      entry = { metrics: [] };
      offlineByChannel.set(row.channel, entry);
    }
    const found = entry.metrics.find((m) => m.metric === row.metric);
    if (found) {
      found.total += row.value;
      found.months += 1;
    } else {
      entry.metrics.push({ metric: row.metric, total: row.value, months: 1 });
    }
  }
  const offlineRows = [...offlineByChannel.entries()]
    .map(([channel, e]) => ({ channel, metrics: e.metrics }))
    .sort((a, b) => a.channel.localeCompare(b.channel));

  const totalDigitalSpend = digital.reduce((a, r) => a + r.spendUsd, 0);
  const totalVendorSpend = vendor.reduce((a, r) => a + r.spendUsd, 0);

  return (
    <div>
      <SectionHead
        title="Paid digital performance"
        sub="Native platform metrics aligned to common fields. Platform-reported conversions are not verified bank outcomes. Channel grain."
      />
      <div className="kpi-row" style={{ marginBottom: 16 }}>
        <Kpi label="Paid spend (demo mart)" value={fmtUsd(totalDigitalSpend)} sub="USD rows only" />
        <Kpi label="Vendor-reported spend" value={fmtUsd(totalVendorSpend)} sub="Separate mart — do not sum with above" />
        <Kpi label="Platforms (demo mart)" value={fmtInt(digital.length)} sub="With USD spend rows" />
        <Kpi label="Platforms (vendor mart)" value={fmtInt(vendor.length)} sub="Vendor delivery evidence" />
      </div>
      <div className="grid">
        <div className="card col-4">
          <div className="card-head">
            <h3 className="card-title">Platform-reported spend</h3>
            <p className="card-sub">Demo paid-media mart, USD rows only</p>
          </div>
          {digital.length ? (
            <BarList items={digital.map((r) => ({ label: r.platform, value: r.spendUsd, display: fmtUsd(r.spendUsd) }))} format={fmtUsd} />
          ) : (
            <div className="empty-note">No USD rows.</div>
          )}
          <p className="card-note">Excludes currencies that cannot be safely converted here.</p>
        </div>
        <div className="card col-4">
          <div className="card-head">
            <h3 className="card-title">Impressions by platform</h3>
            <p className="card-sub">Platform-native counts</p>
          </div>
          {digital.length ? (
            <BarList items={digital.map((r) => ({ label: r.platform, value: r.impressions, tone: "alt" as const }))} format={fmtInt} />
          ) : (
            <div className="empty-note">No impression rows.</div>
          )}
          <p className="card-note">Use platform-native counts for comparisons only when metric definitions are compatible.</p>
        </div>
        <div className="card col-4">
          <div className="card-head">
            <h3 className="card-title">Click-through rate</h3>
            <p className="card-sub">CTR = clicks / impressions</p>
          </div>
          {digital.length ? (
            <BarList
              items={digital
                .filter((r) => r.impressions > 0)
                .sort((a, b) => b.ctr - a.ctr)
                .map((r) => ({ label: r.platform, value: r.ctr, display: fmtPct(r.ctr, 2) }))}
            />
          ) : (
            <div className="empty-note">No impression rows.</div>
          )}
          <p className="card-note">Calculated from platform rows; not a comparable quality score across platforms.</p>
        </div>
      </div>

      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Platform detail — demo paid-media mart</h3>
            <p className="card-sub">Per-platform delivery and response signals (USD rows)</p>
          </div>
          <DataTable
            columns={[
              { key: "p", label: "Platform", render: (r: (typeof digital)[number]) => r.platform },
              { key: "s", label: "Spend", num: true, render: (r: (typeof digital)[number]) => fmtUsd(r.spendUsd) },
              { key: "i", label: "Impressions", num: true, render: (r: (typeof digital)[number]) => fmtInt(r.impressions) },
              { key: "c", label: "Link clicks", num: true, render: (r: (typeof digital)[number]) => fmtInt(r.linkClicks) },
              { key: "ctr", label: "CTR", num: true, render: (r: (typeof digital)[number]) => (r.impressions ? fmtPct(r.ctr, 2) : "—") },
              { key: "rs", label: "Response starts", num: true, render: (r: (typeof digital)[number]) => fmtInt(r.responseStarts) },
              { key: "rsub", label: "Reported submissions", num: true, render: (r: (typeof digital)[number]) => fmtInt(r.reportedSubmissions) },
            ]}
            rows={digital}
            rowKey={(r) => r.platform}
          />
          <p className="card-note">Platform-reported conversions are not verified bank outcomes.</p>
        </div>
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Vendor delivery detail — vendor media mart</h3>
            <p className="card-sub">Broader platform coverage, source-record grain</p>
          </div>
          <DataTable
            columns={[
              { key: "p", label: "Platform", render: (r: (typeof vendor)[number]) => r.platform },
              { key: "s", label: "Spend (USD)", num: true, render: (r: (typeof vendor)[number]) => fmtUsd(r.spendUsd) },
              { key: "i", label: "Reported impressions", num: true, render: (r: (typeof vendor)[number]) => fmtInt(r.impressions) },
              { key: "c", label: "Reported clicks", num: true, render: (r: (typeof vendor)[number]) => fmtInt(r.clicks) },
              { key: "cv", label: "Reported conversions", num: true, render: (r: (typeof vendor)[number]) => fmtInt(r.conversions) },
              { key: "sr", label: "Source rows", num: true, render: (r: (typeof vendor)[number]) => fmtInt(r.sourceRows) },
            ]}
            rows={vendor}
            rowKey={(r) => r.platform}
          />
          <p className="card-note">
            The demo and vendor marts overlap on some platforms. They are shown as separate evidence;
            never sum spend or impressions across the two marts.
          </p>
        </div>
      </div>

      <SectionHead title="Email delivery and engagement" sub="Unique opens can be influenced by privacy proxies. Click-to-delivered is shown alongside the provider’s reported rates." />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Monthly email performance</h3>
            <p className="card-sub">Delivery, opens, clicks and list hygiene by send month</p>
          </div>
          <DataTable
            columns={[
              { key: "m", label: "Month", render: (r: (typeof email)[number]) => r.month },
              { key: "s", label: "Sent", num: true, render: (r: (typeof email)[number]) => fmtInt(r.sent) },
              { key: "d", label: "Delivered", num: true, render: (r: (typeof email)[number]) => fmtInt(r.delivered) },
              { key: "o", label: "Unique opens", num: true, render: (r: (typeof email)[number]) => fmtInt(r.uniqueOpens) },
              { key: "k", label: "Unique clicks", num: true, render: (r: (typeof email)[number]) => fmtInt(r.uniqueClicks) },
              { key: "dr", label: "Delivery rate", num: true, render: (r: (typeof email)[number]) => fmtPct(r.deliveryRate, 1) },
              { key: "or", label: "Open rate", num: true, render: (r: (typeof email)[number]) => fmtPct(r.openRate, 1) },
              { key: "ctd", label: "Click / delivered", num: true, render: (r: (typeof email)[number]) => fmtPct(r.clickToDelivered, 2) },
              { key: "b", label: "Bounces", num: true, render: (r: (typeof email)[number]) => fmtInt(r.bounces) },
              { key: "u", label: "Opt-outs", num: true, render: (r: (typeof email)[number]) => fmtInt(r.optOuts) },
            ]}
            rows={email}
            rowKey={(r) => r.month}
          />
          <p className="card-note">Open and click counts are provider-reported unique metrics; rates are recomputed here from delivered counts.</p>
        </div>
      </div>

      <SectionHead title="Offline media evidence" sub="Reach estimates, plays, delivered pieces and responses remain separate measures." />
      <div className="grid">
        <div className="card col-8">
          <div className="card-head">
            <h3 className="card-title">Offline activity by channel and metric</h3>
            <p className="card-sub">Totals across observed months; each metric is a separate measure</p>
          </div>
          {offlineRows.length ? (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Metric</th>
                    <th className="num">Total</th>
                    <th className="num">Months</th>
                  </tr>
                </thead>
                <tbody>
                  {offlineRows.flatMap((row) =>
                    row.metrics.map((m, i) => (
                      <tr key={`${row.channel}|${m.metric}`}>
                        <td>{i === 0 ? <strong>{row.channel}</strong> : ""}</td>
                        <td>{m.metric}</td>
                        <td className="num">{fmtInt(m.total)}</td>
                        <td className="num">{m.months}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-note">No offline activity rows.</div>
          )}
          <p className="card-note">Metrics are not additive across channels or definitions (reach ≠ impressions ≠ delivered pieces).</p>
        </div>
        <div className="card col-4">
          <div className="card-head">
            <h3 className="card-title">Direct mail evidence</h3>
            <p className="card-sub">Delivered pieces and responses by mail month</p>
          </div>
          {directMail.length ? (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="num">Delivered jobs</th>
                    <th className="num">Response rate</th>
                  </tr>
                </thead>
                <tbody>
                  {directMail.map((r) => (
                    <tr key={r.month}>
                      <td>{r.month}</td>
                      <td className="num">{fmtInt(r.deliveredJobs)}</td>
                      <td className="num">{fmtPct(r.responseRate, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-note">No direct-mail rows.</div>
          )}
          <p className="card-note">Reach estimates, delivered pieces and responses remain separate measures.</p>
        </div>
      </div>

      <SectionHead
        title="Owned social performance"
        sub="Post counts and campaign linkage by owned handle. Platform-reported impressions and reach are not available in this workspace, so no reach or impression totals are shown."
      />
      <div className="grid">
        <div className="card col-12">
          <div className="card-head">
            <h3 className="card-title">Owned handles and campaign linkage</h3>
            <p className="card-sub">Post counts by handle with resolved campaign mappings</p>
          </div>
          <DataTable
            columns={[
              { key: "p", label: "Platform", render: (r: (typeof social)[number]) => r.platform },
              { key: "h", label: "Owned handle", render: (r: (typeof social)[number]) => r.ownedHandle || "—" },
              { key: "n", label: "Posts", num: true, render: (r: (typeof social)[number]) => fmtInt(r.posts) },
              { key: "rc", label: "Resolved campaigns", num: true, render: (r: (typeof social)[number]) => fmtInt(r.resolvedCampaigns) },
              { key: "ur", label: "Unmapped posts", num: true, render: (r: (typeof social)[number]) => fmtInt(r.unresolvedPosts) },
            ]}
            rows={social}
            rowKey={(r) => `${r.platform}|${r.ownedHandle}`}
          />
          <p className="card-note">Unmapped posts stay visible; they are not silently assigned to canonical campaigns. The gold social dimension carries post metadata and resolution status only — impression and reach metrics are not available here.</p>
        </div>
      </div>
    </div>
  );
}
