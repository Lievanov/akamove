import supabase from "@/lib/supabase/client";
import { getActiveTenantId } from "@/lib/tenant/activeTenant";
import { ilikeAny } from "@/lib/supabase/filters";
import { classLabel } from "@/lib/classLabel";

// Includes archived classes, so old payments and schedules keep their
// names. Offer only activeClasses() for new ones.
export const getAllClasses = async () => {
  try {
    const tenantId = getActiveTenantId();
    const [classResult, typeResult] = await Promise.all([
      supabase
        .from("class")
        .select("id, name, level, class_type, order, archived_at, capacity")
        .eq("tenant_id", tenantId),
      supabase.from("class_type").select("id, name").eq("tenant_id", tenantId),
    ]);
    const { data, error } = classResult;
    if (error) throw error;
    const typeNames = new Map((typeResult.data ?? []).map((t) => [t.id, t.name]));
    // e.g. "Salsa Beginner 1"
    const updatedData = data.map((item) => ({
      ...item,
      label: classLabel({
        type: typeNames.get(item.class_type),
        name: item.name,
        level: item.level,
      }),
    }));
    return updatedData;
  } catch (error) {
    console.error("Error retrieving classes from database");
  }
};

// The classes to offer in a picker. keepIds: ones already chosen, which
// stay even if archived.
export const activeClasses = (classes, keepIds = []) =>
  (classes ?? []).filter((c) => !c.archived_at || keepIds.includes(c.id));

// Classes with a maximum are booked by date (api/booking), so a period
// payment can't include them.
export const unlimitedClasses = (classes, keepIds = []) =>
  (classes ?? []).filter((c) => c.capacity == null || keepIds.includes(c.id));

// Given a list of classes (with class_type + order), map each class id to the
// next class in the same class_type track (the smallest order strictly greater
// than the current one). Classes with no successor map to themselves.
export const buildNextClassMap = (classes = []) => {
  const map = {};
  for (const c of classes) {
    if (c.order == null || c.class_type == null) {
      map[c.id] = c.id;
      continue;
    }
    const next = classes
      .filter((o) => o.class_type === c.class_type && o.order > c.order)
      .sort((a, b) => a.order - b.order)[0];
    map[c.id] = next ? next.id : c.id;
  }
  return map;
};

export const getClassesCount = async () => {
  try {
    let { count, error } = await supabase
      .from("class")
      .select("id", { count: "exact", head: true })
      .is("archived_at", null)
      .eq("tenant_id", getActiveTenantId());
    if (error) throw error;
    return count;
  } catch (error) {
    console.error("Error retrieving class count from database");
  }
};

export const getClassesByType = async (classType) => {
  try {
    let { data, error } = await supabase
      .from("class")
      .select("*")
      .eq("class_type", classType)
      .is("archived_at", null)
      .eq("tenant_id", getActiveTenantId())
      .order("order");
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error retrieving classes from database");
  }
};

export const getClassesByStudent = async (
  startPage,
  endPage,
  searchTerm,
  period_name
) => {
  try {
    let query = supabase
      .from("classes_by_student_view")
      .select("*")
      .eq("tenant_id", getActiveTenantId())
      .range(startPage, endPage)
      .order("class_info", { ascending: true })
      .order("last_name", { ascending: true });

    if (searchTerm) {
      query = query.or(ilikeAny(["first_name", "last_name", "phone", "class_info"], searchTerm));
    }

    if (period_name) {
      query = query.ilike("period_name", `%${period_name}%`);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error retrieving classes by student " + error);
  }
};

// Students enrolled (paid) in one class for a period, by last name.
export const getClassRoster = async (classId, periodId) => {
  try {
    const { data, error } = await supabase
      .from("classes_by_student_view")
      .select("id, first_name, last_name, phone")
      .eq("tenant_id", getActiveTenantId())
      .eq("class_id", classId)
      .eq("period_id", periodId)
      .order("last_name", { ascending: true })
      .order("first_name", { ascending: true });
    if (error) throw error;
    return data ?? [];
  } catch (error) {
    console.error("Error retrieving class roster", error);
  }
};

export const getClassesByStudentCount = async (searchTerm, period_name) => {
  try {
    let query = supabase
      .from("classes_by_student_view")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", getActiveTenantId());

    if (searchTerm) {
      query = query.or(ilikeAny(["first_name", "last_name", "phone", "class_info"], searchTerm));
    }

    if (period_name) {
      query = query.ilike("period_name", `%${period_name}%`);
    }

    const { count, error } = await query;
    if (error) throw error;
    return count;
  } catch (error) {
    console.error(
      "Error retrieving class by student count count from database"
    );
  }
};

export const updateAllClassesByClassType = async (data) => {
  try {
    // New levels are built client-side (ClassByType) without a tenant_id;
    // stamp every row so their inserts pass the tenant RLS check.
    const tenantId = getActiveTenantId();
    let { error } = await supabase
      .from("class")
      .upsert(data.map((row) => ({ ...row, tenant_id: tenantId })));
    if (error) throw error;
    return true;
  } catch (error) {
    console.error(
      "Error updating classes by class type " + JSON.stringify(error)
    );
    return false;
  }
};

export const updateClassById = async (id, data) => {
  try {
    let { error } = await supabase
      .from("class")
      .update(data)
      .eq("id", id);
    if (error) throw error;
    return true;
  } catch (error) {
    console.error(
      "Error updating class by id in database",
      JSON.stringify(error)
    );
    return false;
  }
};

// Deletes a class, or archives it when someone paid for it or attended it
// (migration 032). Returns "deleted", "archived", "has_bookings" when
// someone has a spot in an upcoming date (nothing changes), or null if it
// failed.
export const removeClass = async (id) => {
  try {
    const { data, error } = await supabase.rpc("remove_class", { p_class_id: id });
    if (error?.message === "class_has_bookings") return "has_bookings";
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error removing class", JSON.stringify(error));
    return null;
  }
};
