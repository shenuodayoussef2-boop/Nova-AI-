// إدارة مهام: إضافة، إكمال، فلترة
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

public class TaskManager {
    public record Task(int id, String title, boolean done) {}

    private final List<Task> tasks = new ArrayList<>();
    private int nextId = 1;

    public Task add(String title) {
        if (title == null || title.isBlank()) throw new IllegalArgumentException("العنوان مطلوب");
        Task t = new Task(nextId++, title.trim(), false);
        tasks.add(t);
        return t;
    }

    public boolean complete(int id) {
        for (int i = 0; i < tasks.size(); i++) {
            if (tasks.get(i).id() == id) {
                tasks.set(i, new Task(id, tasks.get(i).title(), true));
                return true;
            }
        }
        return false;
    }

    public List<Task> filter(boolean done) {
        return tasks.stream().filter(t -> t.done() == done).collect(Collectors.toList());
    }
}
