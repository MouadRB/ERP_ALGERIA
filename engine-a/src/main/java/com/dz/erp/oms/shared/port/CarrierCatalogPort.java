package com.dz.erp.oms.shared.port;

import java.util.Set;

/** Which carriers this deployment can actually ship with (adapters enabled in configuration). */
public interface CarrierCatalogPort {

    /** Upper-case carrier codes, e.g. {@code MANUAL}, {@code YALIDINE}. */
    Set<String> availableCarrierCodes();
}
