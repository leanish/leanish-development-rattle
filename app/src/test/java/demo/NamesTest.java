package demo;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class NamesTest {
    @Test
    public void joins() {
        assertEquals("a, b", Names.joined("a", "b"));
    }
}
